// Esqueleto do logo: as orelhas da raposa dobram como orelhas de verdade.
// Cada ponto do desenho gira em torno da base da orelha por um ângulo proporcional à sua altura
// nela (0 na base, 1 na ponta). Assim a orelha curva inteira, sem emenda com a cabeça.
// Puro TypeScript, sem dependências: serve ao app, ao vídeo e ao gerador do SVG animado.

/** O mesmo desenho de assets/logo.svg (viewBox 0 0 705 734). */
export const FOX_PATH =
  'M404.5 718.3C398.4 714.7 387.2 708.1 379.5 703.7C331.7 676.3 307.0 659.1 294.4 644.5C289.4 638.8 288.3 638.1 289.9 642.1C292.0 647.2 297.0 660.2 297.0 660.6C297.0 661.6 284.3 651.3 277.2 644.5C267.6 635.5 258.7 624.7 251.5 613.5C239.8 595.4 234.8 580.8 234.6 564.8C234.5 559.4 234.2 555.0 233.8 555.0C232.8 555.0 219.8 567.9 217.1 571.5L214.9 574.5L215.6 567.0C216.8 551.9 224.0 536.6 235.3 524.4C242.1 517.1 244.0 515.8 244.0 518.3C244.0 522.9 258.0 546.9 267.6 558.9C273.6 566.3 302.0 595.3 302.7 594.6C302.8 594.5 302.6 593.0 302.1 591.2C300.7 586.4 299.7 575.0 300.6 575.0C301.1 575.0 303.0 577.9 304.8 581.4C309.7 590.8 322.2 609.2 330.3 619.0C339.0 629.3 356.7 647.7 367.3 657.3L375.2 664.4L373.5 660.4C367.0 645.6 365.4 631.2 368.9 618.5C372.8 604.5 379.5 594.4 396.9 576.7C412.3 560.9 435.2 543.4 463.0 526.0C471.0 521.1 478.3 516.6 480.0 515.6C481.7 514.6 478.8 518.0 471.4 526.0C444.8 554.5 419.5 598.1 409.5 632.5C404.8 648.7 403.7 657.8 404.3 676.0C404.8 694.1 406.1 700.1 412.6 715.8C414.5 720.5 416.0 724.4 415.8 724.5C415.6 724.7 410.6 721.9 404.5 718.3ZM341.0 546.0C332.6 544.2 322.9 538.4 310.0 527.5C294.5 514.4 283.5 508.7 256.4 499.9C233.0 492.3 222.9 488.3 202.5 478.5L186.5 470.8L196.0 471.4C201.2 471.7 209.0 472.8 213.3 473.9C217.6 474.9 220.8 475.4 220.3 475.0C212.6 468.3 194.9 456.8 185.5 452.4C170.9 445.4 154.0 443.3 140.1 446.5C136.6 447.4 133.5 447.8 133.3 447.6C133.0 447.3 134.0 444.9 135.5 442.1C141.2 431.7 154.9 419.1 168.4 411.8L175.5 407.9L171.0 408.5C168.5 408.9 163.1 410.0 159.0 411.0C154.9 412.0 149.2 413.1 146.5 413.5L141.5 414.1L145.0 411.4C150.0 407.5 161.2 395.9 160.6 395.3C160.3 395.0 156.8 393.7 152.8 392.3C130.2 384.7 108.9 369.4 97.8 352.7C95.2 348.9 91.0 340.3 88.4 333.7C83.3 320.6 82.4 319.2 71.0 305.5C55.3 286.7 47.3 274.1 37.5 253.0C23.0 221.7 15.2 186.9 10.9 135.1C9.5 117.6 10.2 83.2 12.5 67.2C16.4 38.7 21.6 21.5 28.6 14.2L32.9 9.7L40.2 10.3C66.3 12.4 110.3 38.6 155.0 78.6C170.9 92.8 201.4 123.8 215.4 140.0C221.3 146.9 228.5 155.2 231.4 158.5C248.0 177.7 274.7 216.9 290.2 244.7C295.2 253.9 297.9 257.8 298.9 257.5C301.8 256.4 317.9 254.0 328.5 253.0C351.5 250.9 377.6 252.3 399.6 256.8L408.7 258.7L415.1 247.1C427.5 224.4 443.4 199.5 456.4 182.6C459.8 178.2 464.6 171.9 467.2 168.6C487.3 142.4 528.1 98.5 551.5 78.1C597.0 38.2 639.2 13.0 665.0 10.3C675.4 9.3 680.5 14.5 686.1 32.0C694.7 58.7 697.9 101.3 694.5 141.0C690.3 188.7 682.3 224.0 669.4 252.0C659.2 274.2 650.7 287.5 633.6 307.9C626.9 315.9 623.3 321.3 621.4 325.9C611.7 349.5 609.1 354.0 599.1 364.4C595.5 368.1 588.7 373.8 584.0 377.0C574.8 383.2 558.6 391.1 550.8 393.2C548.1 393.8 546.0 394.9 546.0 395.5C546.0 396.9 556.5 407.6 561.4 411.2C565.2 413.9 565.2 414.0 562.7 414.0C561.3 414.0 554.0 412.6 546.7 411.0C539.3 409.4 532.6 408.0 531.9 408.0C531.1 408.0 533.8 409.8 537.9 412.0C546.8 416.9 555.0 423.1 561.1 429.7C566.0 434.9 573.6 445.7 572.9 446.4C572.7 446.7 569.3 446.0 565.5 444.9C555.8 442.2 541.5 442.3 532.4 445.1C519.1 449.2 509.2 455.4 489.9 471.5C471.1 487.2 458.2 494.8 431.0 506.1C417.8 511.6 409.6 516.7 397.2 527.1C377.6 543.6 372.2 546.1 356.0 546.6C350.2 546.8 343.5 546.5 341.0 546.0ZM364.6 533.5C369.7 530.5 376.7 522.9 377.6 519.4C378.8 514.6 377.0 511.7 371.5 509.7C367.4 508.3 363.8 508.0 351.5 508.3C335.5 508.6 331.3 509.7 328.9 514.1C325.5 520.5 338.4 534.4 351.0 538.0C353.7 538.8 358.0 537.4 364.6 533.5ZM318.5 463.0C314.3 434.2 305.2 416.4 288.4 404.0C279.6 397.4 267.2 392.0 257.5 390.5L253.5 389.8L259.0 393.1C264.7 396.4 277.8 408.8 279.9 412.9C280.9 414.6 279.5 413.9 274.3 410.0C260.8 399.7 241.4 392.9 221.5 391.4L212.5 390.7L217.2 395.2C222.1 400.0 223.9 403.0 226.0 409.5C231.4 426.5 242.0 439.0 256.7 445.6C259.6 446.9 268.3 449.6 276.1 451.5C283.9 453.5 293.1 456.4 296.7 458.0C304.0 461.3 314.5 469.4 317.5 473.9C320.3 478.2 320.5 476.1 318.5 463.0ZM401.2 462.7C408.6 457.8 416.4 454.9 432.0 451.0C449.0 446.8 457.5 442.7 465.5 434.6C471.7 428.5 477.6 418.0 481.6 406.5C482.7 403.4 485.3 399.5 488.3 396.3L493.3 391.0L489.2 391.0C470.9 391.0 446.5 398.9 432.1 409.5C428.6 412.1 426.1 413.6 426.6 412.8C429.4 408.1 437.3 400.3 444.3 395.5L452.5 389.8L448.0 390.5C429.0 393.5 405.9 410.3 397.7 427.1C392.2 438.3 388.1 454.2 386.5 470.5L385.8 477.5L390.9 471.9C393.7 468.8 398.3 464.6 401.2 462.7ZM191.9 361.8C196.7 356.7 203.7 349.4 207.5 345.5C217.8 335.3 230.0 329.3 244.9 327.5L250.2 326.8L240.4 321.4C235.1 318.4 228.2 314.1 225.1 311.8C219.2 307.4 192.0 280.4 192.0 278.9C192.0 278.4 194.4 279.0 197.2 280.1C212.1 286.1 236.3 295.1 236.6 294.7C236.8 294.5 232.2 290.4 226.2 285.5C210.0 272.1 184.3 245.7 166.9 224.5C158.3 214.1 150.3 204.6 149.1 203.6C148.0 202.5 147.0 201.3 147.0 200.9C147.0 199.2 162.2 206.0 172.8 212.5L177.1 215.2L172.5 206.0C162.4 185.9 146.6 163.1 129.6 144.1C125.4 139.4 122.2 135.5 122.4 135.2C123.1 134.6 135.7 142.7 145.8 150.2C165.0 164.5 183.8 185.5 201.1 212.0C215.0 233.2 215.4 233.7 213.6 228.5C208.9 214.8 195.0 187.3 182.4 166.3C136.7 90.7 81.8 35.2 48.7 31.4C44.3 30.9 43.1 31.1 40.7 33.0C34.9 37.6 28.4 55.3 25.8 73.5C24.0 86.2 24.3 122.0 26.4 140.0C28.0 154.1 32.6 177.9 35.4 187.0C46.6 223.2 69.2 253.8 101.0 275.8C106.2 279.4 111.0 282.8 111.5 283.3C113.1 284.8 92.4 283.4 85.5 281.6C82.2 280.7 76.4 278.4 72.7 276.5L65.9 273.0L68.0 276.8C70.9 281.9 82.1 294.5 90.0 301.4C99.1 309.3 113.3 319.3 126.8 327.2C137.5 333.4 138.1 333.9 135.5 334.6C132.5 335.3 116.4 334.5 113.4 333.4C111.8 332.8 111.9 333.2 114.0 335.4C119.1 341.1 127.7 346.0 147.0 354.3C153.9 357.2 164.0 362.2 169.5 365.3C175.0 368.4 180.3 371.0 181.4 371.0C182.6 371.0 186.7 367.4 191.9 361.8ZM540.5 363.5C547.1 359.9 555.9 355.6 560.0 354.0C572.6 348.8 583.2 343.2 589.3 338.4C592.5 335.8 594.9 333.6 594.7 333.4C594.5 333.2 591.7 333.5 588.4 334.0C581.7 335.1 572.0 335.3 569.6 334.4C568.4 333.9 569.2 333.1 572.7 331.2C598.7 317.5 626.5 294.9 637.2 278.8C639.9 274.6 640.2 272.9 637.8 274.7C635.3 276.5 623.4 281.0 617.0 282.5C613.4 283.3 606.7 284.0 602.0 284.0L593.6 284.0L602.0 278.4C613.8 270.5 617.2 267.8 627.4 258.0C657.6 228.9 672.4 196.5 678.9 144.9C684.1 103.7 681.9 67.1 672.8 45.2C667.5 32.4 663.6 29.7 653.5 32.0C646.9 33.4 634.8 39.7 623.6 47.3C613.4 54.3 586.4 80.4 575.3 94.0C550.1 124.9 530.5 154.0 511.6 188.8C502.3 205.9 491.2 230.6 492.3 231.7C492.6 231.9 494.0 229.9 495.5 227.3C499.7 220.1 514.6 198.5 521.3 190.0C538.4 168.2 555.7 152.7 579.9 137.5L584.3 134.8L582.4 137.3C581.4 138.7 576.9 144.2 572.5 149.6C555.1 170.9 547.8 181.4 537.6 199.9C531.7 210.6 529.4 215.5 530.8 214.7C531.2 214.4 534.5 212.4 538.2 210.1C545.0 206.0 549.1 204.0 556.4 201.4L560.3 200.0L557.9 202.9C546.2 217.2 523.8 243.5 516.1 251.9C506.4 262.4 485.2 282.0 474.0 290.6C470.7 293.2 468.2 295.5 468.4 295.7C468.6 295.9 471.6 294.9 475.1 293.5C480.9 291.1 485.2 289.4 508.3 280.6L515.2 277.9L513.1 280.5C508.4 286.6 492.9 302.0 485.5 308.1C478.1 314.2 468.8 320.1 459.7 324.7L455.9 326.6L463.3 327.8C481.5 330.6 494.8 339.2 510.8 358.3C518.1 367.1 523.5 371.3 526.5 370.6C527.6 370.3 533.9 367.1 540.5 363.5ZM332.5 303.4C329.2 291.6 321.2 275.5 315.6 269.3C311.2 264.5 300.8 257.9 299.5 259.2C298.0 260.6 306.0 272.7 318.5 288.2C321.8 292.2 326.7 299.5 329.4 304.3C332.1 309.1 334.4 312.9 334.6 312.7C334.9 312.5 333.9 308.3 332.5 303.4Z'

export const FOX_VIEWBOX = '0 0 705 734'

/** Ângulo de cada orelha em graus. Positivo abre a orelha para fora; negativo, para dentro (atenta). */
export type FoxPose = { left: number; right: number }

export const REST: FoxPose = { left: 0, right: 0 }

type Ear = { pivot: [number, number]; tip: [number, number]; side: 1 | -1 }
// Base e ponta de cada orelha, medidas no desenho. side: o sentido de "para fora".
const LEFT: Ear = { pivot: [190, 318], tip: [26, 14], side: -1 }
const RIGHT: Ear = { pivot: [516, 318], tip: [682, 14], side: 1 }
const MIDDLE = 352

type Cmd = { c: string; n: number[] }
const CMDS: Cmd[] = [...FOX_PATH.matchAll(/([MLCZ])([^MLCZ]*)/g)].map((m) => ({ c: m[1], n: (m[2].match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number) }))

// Peso de cada ponto em cada orelha (0 a 1), calculado uma vez.
function weights(ear: Ear, x: number, y: number) {
  if ((ear.side < 0 ? x > MIDDLE : x < MIDDLE) || y > 420) return 0
  const ax = ear.tip[0] - ear.pivot[0]
  const ay = ear.tip[1] - ear.pivot[1]
  const len2 = ax * ax + ay * ay
  const t = ((x - ear.pivot[0]) * ax + (y - ear.pivot[1]) * ay) / len2
  const k = Math.max(0, Math.min(1, (t - 0.02) / 0.85))
  return k * k * (3 - 2 * k)
}
const W = CMDS.map((cmd) => {
  const w: number[] = []
  for (let i = 0; i < cmd.n.length; i += 2) w.push(weights(LEFT, cmd.n[i], cmd.n[i + 1]), weights(RIGHT, cmd.n[i], cmd.n[i + 1]))
  return w
})

const r1 = (v: number) => Math.round(v * 10) / 10

/** O desenho na pose pedida, pronto para o atributo `d`. */
export function foxPath(pose: FoxPose): string {
  if (!pose.left && !pose.right) return FOX_PATH
  const aL = ((LEFT.side * pose.left) * Math.PI) / 180
  const aR = ((RIGHT.side * pose.right) * Math.PI) / 180
  let out = ''
  CMDS.forEach((cmd, ci) => {
    out += cmd.c
    const w = W[ci]
    for (let i = 0, j = 0; i < cmd.n.length; i += 2, j += 2) {
      let x = cmd.n[i]
      let y = cmd.n[i + 1]
      for (const [ear, a, wt] of [
        [LEFT, aL, w[j]],
        [RIGHT, aR, w[j + 1]],
      ] as const) {
        if (!wt || !a) continue
        const th = a * wt
        const dx = x - ear.pivot[0]
        const dy = y - ear.pivot[1]
        const c = Math.cos(th)
        const s = Math.sin(th)
        x = ear.pivot[0] + dx * c - dy * s
        y = ear.pivot[1] + dx * s + dy * c
      }
      out += `${i ? ' ' : ''}${r1(x)} ${r1(y)}`
    }
  })
  return out
}

// ---------------- movimentos ----------------
// Cada movimento é uma função do tempo (s) que devolve a pose; `duration` diz quando termina.
export type FoxMove = 'twitch' | 'twitchLeft' | 'twitchRight' | 'perk' | 'happy' | 'listen'

// Mola amortecida: sobe rápido, passa um pouco do ponto e assenta.
const flick = (t: number, amp: number, freq = 4.4, damp = 8.5) => (t < 0 ? 0 : amp * Math.sin(2 * Math.PI * freq * t) * Math.exp(-damp * t))

export const MOVES: Record<FoxMove, { duration: number; pose: (t: number) => FoxPose }> = {
  // Uma orelha dá um tremelique, a outra responde logo depois.
  twitch: { duration: 0.75, pose: (t) => ({ left: flick(t, 13), right: flick(t - 0.16, 9) }) },
  twitchLeft: { duration: 0.55, pose: (t) => ({ left: flick(t, 14), right: 0 }) },
  twitchRight: { duration: 0.55, pose: (t) => ({ left: 0, right: flick(t, 14) }) },
  // Atenta: as duas orelhas se erguem e viram para a frente, seguram e voltam com um balanço.
  perk: {
    duration: 1.5,
    pose: (t) => {
      const up = t < 0.25 ? Math.sin(((t / 0.25) * Math.PI) / 2) : t < 0.9 ? 1 : Math.max(0, 1 - (t - 0.9) / 0.3)
      const settle = t > 0.9 ? flick(t - 1.2, 3) : 0
      return { left: -8 * up + settle, right: -8 * up + settle }
    },
  },
  // Contente: as duas orelhas dão dois tremeliques juntas.
  happy: { duration: 0.95, pose: (t) => ({ left: flick(t, 11, 5) + flick(t - 0.42, 8, 5), right: flick(t - 0.04, 11, 5) + flick(t - 0.46, 8, 5) }) },
  // Escutando: balanço lento e alternado (use em loop enquanto algo carrega).
  listen: { duration: 2.4, pose: (t) => ({ left: 5 * Math.sin((2 * Math.PI * t) / 1.2), right: -5 * Math.sin((2 * Math.PI * t) / 1.2) }) },
}

// ---------------- partes, para o mascote atuar ----------------
// O desenho tem 8 contornos: 0 peito, 1 cabeça e orelhas, 2 focinho, 3 e 4 olhos, 5 e 6 dentro
// das orelhas, 7 marca da testa. Separando olhos e focinho, dá para piscar e olhar para os lados.
const SUBPATHS = FOX_PATH.match(/M[^M]*/g) ?? []
const EYE_LEFT = 3
const EYE_RIGHT = 4
const NOSE = 2

/** Centro de cada olho no desenho, para piscar e olhar a partir dele. */
export const EYE_CENTERS: [number, number][] = [
  [266, 434],
  [440, 434],
]

/**
 * Cabeça sem os buracos dos olhos e do focinho (para pintá-los por cima, de outra cor) e os
 * olhos e o focinho à parte. A pose das orelhas vale para a cabeça.
 */
export function foxParts(pose: FoxPose) {
  const full = foxPath(pose).match(/M[^M]*/g) ?? []
  const body = full.filter((_, i) => i !== EYE_LEFT && i !== EYE_RIGHT && i !== NOSE).join('')
  // Contorno externo de cabeça e orelhas, sem os vãos das orelhas: serve de fundo sólido.
  const outline = full[1] ?? ''
  return { body, outline, eyes: [SUBPATHS[EYE_LEFT], SUBPATHS[EYE_RIGHT]], nose: SUBPATHS[NOSE] }
}
