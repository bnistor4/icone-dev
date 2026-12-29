import { highlight } from '../lib/code'

export const Code = ({ line }: { line: string }) => highlight(line).map(({ text, kind }, index) =>
  kind ? <span key={index} className={kind}>{text}</span> : text)
