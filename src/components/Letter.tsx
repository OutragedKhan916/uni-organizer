/** A grade letter with its + or − raised. */
export default function Letter({ grade }: { grade: string }) {
  const [, letter, sign] = grade.match(/^(.+?)([+-]?)$/) ?? [grade, grade, '']
  return <>{letter}{sign && <sup>{sign === '-' ? '−' : sign}</sup>}</>
}
