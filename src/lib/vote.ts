/**
 * 엔딩의 번호 질문('1번 사고, 2번 계획된 범죄')을 대본 문장에서 찾는다. 못 찾으면 카드 없이 지나간다.
 * 12/16 인스타 분석: 캡션 속 번호 질문은 묻혀서 댓글 0개 → 화면에 크게 띄우려고 선택지를 뽑는다.
 * 질문과 선택지가 두 문장에 나뉘어도 잡도록 다음 세그먼트를 이어 붙여 본다.
 */
export function findVote(segments: Array<{ text: string }>): { start: number; options: string[] } | undefined {
  // 12/27: 16자 제한 때문에 '끝까지 총을 거부하고 사람을 구한다'(19자)가 걸려 카드가 통째로 안 나왔다 → 28자
  const opt = "([^,.!?…·\\n]{1,28}?)";
  const sep = "\\s*[,.]?\\s*(?:아니면\\s*|또는\\s*)?";
  const re = new RegExp(
    `1번[은는이가:]?\\s*${opt}${sep}2번[은는이가:]?\\s*${opt}(?:${sep}3번[은는이가:]?\\s*${opt})?\\s*(?:[,.!?…]|$|이라고|라고|일까|인가)`,
  );
  for (let i = Math.max(0, segments.length - 6); i < segments.length; i++) {
    if (!segments[i].text.includes("1번")) continue;
    const m = (segments[i].text + " " + (segments[i + 1]?.text ?? "")).match(re);
    if (!m) continue;
    const options = [m[1], m[2], m[3]].filter((x): x is string => !!x).map((x) => x.trim()).filter(Boolean);
    if (options.length >= 2) return { start: i, options };
  }
  return undefined;
}
