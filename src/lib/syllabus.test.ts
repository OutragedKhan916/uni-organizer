import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { parseSyllabus } from './syllabus'
import { toLines, wordLines } from './syllabus-file'

// Made-up course and people, laid out like the university's syllabus template.
const TABLE = `A | Course
Number ABC 101: Sample Studies
C | Number of
3-0-3
D Faculty Name Jane Doe
E | Term/ Year Fall 2026
F | Sections
CRN | Days | Time | Location
11111 | Tue.
11:00 am - 12:15 pm | Main Building 1
Sec. (03) | Thu.
22222 | Tue.
2:00 pm - 3:15 pm | Main Building 2
Sec. (04) | Thu.
G | Instructor
Information | Office | Telephone | Email
M100 | 060000000 | jdoe@example.edu
Office Hours:
● | TR: 12:30 – 01:45 pm
● OR by appointment arranged via email.
93– 100 | 4.0 | A | 74 – 78.99 | 2.3 | C+
89 – 92.99 | 3.7 | A- | 69 – 73.99 | 2.0 | C
86 – 88.99 | 3.3 | B+ | 63 – 68.99 | 1.7 | C-
82 – 85.99 | 3.0 | B | 60 – 62.99 | 1.0 | D
79 – 81.99 | 2.7 | B- | Less Than 60 | 0 | F
Assessment | Weight | Due Date (Week #)
Reading | Quizzes/ 15% | As announced.
Assignments
Topic 1 exam | 20% | Week 4
Final Exam (Topic 4) | 25% | Per University Schedule
Total | 100%
15 Sep. | A topic | Topic Exam 1
Thu. Sep. 17
13 Oct. | Topic Exam 2
A topic
Tue. Oct. 13`.split('\n')

describe('parseSyllabus', () => {
  it('reads a table-style syllabus', () => {
    const s = parseSyllabus(TABLE)
    assert.deepEqual([s.code, s.name, s.credits, s.semester], ['ABC 101', 'Sample Studies', '3', 'Fall 2026'])
    assert.deepEqual([s.instructor, s.email, s.office, s.officeHours], ['Jane Doe', 'jdoe@example.edu', 'M100', 'TR: 12:30 – 01:45 pm'])
    assert.deepEqual(s.sections, [
      { name: 'Section 03', schedule: 'Tue, Thu 11:00 am - 12:15 pm', room: 'Main Building 1' },
      { name: 'Section 04', schedule: 'Tue, Thu 2:00 pm - 3:15 pm', room: 'Main Building 2' },
    ])
    assert.deepEqual(s.assessments, [
      { name: 'Reading Quizzes/ Assignments', weight: 15 },
      { name: 'Topic 1 exam', weight: 20 },
      { name: 'Final Exam (Topic 4)', weight: 25 },
    ])
    assert.equal(s.scale.length, 10)
    assert.deepEqual(s.scale[1], { letter: 'A-', min: 89, points: 3.7 })
    assert.deepEqual(s.dates, [{ title: 'Topic Exam 1', date: '2026-09-17' }, { title: 'Topic Exam 2', date: '2026-10-13' }])
  })
  it('leaves blank what a short syllabus does not say', () => {
    const s = parseSyllabus([
      'ABC 101L – Sample Lab', 'Name and Contact Information of Instructor:', 'Ms. Jane Doe', 'Office: ESB 1',
      'Office Hours: will be posted online, also by appointment',
      'Assessment | Weight (of your total course grade) | Due Date', 'Labs reports | 5% | Same day', 'Lab Policy:',
      'Arriving late will result in a 20% deduction.',
    ], 'F26-ABC101L-Syllabus.docx')
    assert.deepEqual([s.code, s.name, s.semester, s.instructor, s.office], ['ABC 101L', 'Sample Lab', 'Fall 2026', 'Ms. Jane Doe', 'ESB 1'])
    assert.deepEqual([s.credits, s.officeHours, s.email], ['', '', ''])
    assert.deepEqual(s.assessments, [{ name: 'Labs reports', weight: 5 }])
    assert.deepEqual([s.sections, s.scale, s.dates], [[], [], []])
  })
})

describe('grade counts', () => {
  const read = (...extra: string[]) => parseSyllabus(['Assessment | Weight', 'Quizzes | 20%', 'Lab reports | 30%', 'Total | 100%', ...extra]).assessments
  it('counts numbered and listed entries in the schedule', () => {
    const [quizzes, labs] = read('SCHEDULE', 'Week 2 | Quiz', 'Week 5 | Reading Quiz', 'Lab1 – Pointers', 'Lab2 - Vectors', 'Lab3 - Classes')
    assert.deepEqual([quizzes.count, quizzes.countFrom, labs.count], [2, 'schedule', 3])
  })
  it('prefers a stated number and reads dropped grades', () => {
    const [quizzes, labs] = read('The best 8 out of 10 quizzes count.', 'There are 6 labs.', 'SCHEDULE', 'Quiz', 'Quiz')
    assert.deepEqual([quizzes.count, quizzes.drop, labs.count], [10, 2, 6])
  })
  it('leaves the count out when nothing says', () => {
    assert.deepEqual(read('Quizzes (20%) are short.').map((a) => a.count), [undefined, undefined])
  })
})

describe('numbered-section syllabus', () => {
  it('reads cutoffs, counts, office hours and table dates', () => {
    const s = parseSyllabus([
      'ABC 221 – Sample Systems', '4 credit hours, 3 contact hours per week.',
      'Office Hours:', 'Monday: | 9:30 AM – 11:45 AM', 'Tuesday: | 11:00 AM – 12:15 AM', '5. Course Description:',
      '10. Schedule of Laboratory:', 'Assignment | Due Date', 'Gates | 1 week of classes', 'Adders | 2 week of classes',
      '12. Student Evaluation:', 'Assessment | Weight | Due Date', 'Labs | 10 % | c.f. Section 10',
      'Quizzes (x 3) | 10% | September 22, 2026', 'October 22, 2026', 'November 19, 2026',
      'Midterm #1 Exam | 20% | September 30, 2026', 'Final Exam | 40% | TBA',
      'A | >=95', 'A- | >=91 and < 95', 'B+ | >=86 to <91', 'B | >=82 to <86', 'B- | >=77 to <82', 'F | <53',
    ], 'Syllabus-ABC221-Fall-2026.pdf')
    assert.deepEqual([s.credits, s.semester], ['4', 'Fall 2026'])
    assert.equal(s.officeHours, 'Monday: 9:30 AM – 11:45 AM; Tuesday: 11:00 AM – 12:15 AM')
    assert.deepEqual(s.assessments.map((a) => a.count), [2, 3, undefined, undefined])
    assert.deepEqual(s.scale.map((g) => `${g.letter} ${g.min}`), ['A 95', 'A- 91', 'B+ 86', 'B 82', 'B- 77', 'F 0'])
    assert.deepEqual(s.dates.map((d) => `${d.title} ${d.date}`), [
      'Quiz 1 2026-09-22', 'Quiz 2 2026-10-22', 'Quiz 3 2026-11-19', 'Midterm #1 Exam 2026-09-30',
    ])
  })
})

describe('syllabus files', () => {
  it('reads Word paragraphs and table rows', () => {
    const xml = '<w:p><w:r><w:t>Fish &amp; </w:t></w:r><w:r><w:t xml:space="preserve">chips</w:t></w:r></w:p>' +
      '<w:tbl><w:tr><w:tc><w:p><w:t>Labs</w:t></w:p></w:tc><w:tc><w:p><w:t>5%</w:t></w:p></w:tc></w:tr></w:tbl>'
    assert.deepEqual(wordLines(xml), ['Fish & chips', 'Labs | 5%'])
  })
  it('puts PDF text in reading order with cell breaks', () => {
    const at = (str: string, x: number, y: number) => ({ str, x, y, width: str.length * 5, height: 10 })
    assert.deepEqual(toLines([at('20%', 200, 100), at('Exam', 10, 101), at('Title', 10, 130)]), ['Title', 'Exam | 20%'])
  })
})
