import type { ParticipantResultContext } from "../../shared/contracts";

const imageWidth = 1200;
const imageHeight = 900;

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function wrapText(value: string, limit: number): string[] {
  const lines: string[] = [];
  let line = "";

  for (const word of value.trim().split(/\s+/)) {
    const wordParts = Array.from(word).reduce<string[]>((parts, character) => {
      const current = parts[parts.length - 1] ?? "";
      if (current.length === limit) parts.push(character);
      else if (parts.length) parts[parts.length - 1] = `${current}${character}`;
      else parts.push(character);
      return parts;
    }, []);

    for (const part of wordParts) {
      const candidate = line ? `${line} ${part}` : part;
      if (candidate.length <= limit) {
        line = candidate;
      } else {
        lines.push(line);
        line = part;
      }
    }
  }

  if (line) lines.push(line);
  return lines;
}

function renderLines(lines: string[], x: number, lineHeight: number): string {
  return lines
    .map((line, index) => `<tspan x="${x}" dy="${index === 0 ? 0 : lineHeight}">${escapeXml(line)}</tspan>`)
    .join("");
}

export function createParticipantResultSvg(result: ParticipantResultContext): string {
  const eventLines = wrapText(result.eventName, 42).slice(0, 2);
  const recipientLines = wrapText(result.result.recipientName, 20).slice(0, 3);
  const recipientStartY = recipientLines.length === 1 ? 450 : recipientLines.length === 2 ? 405 : 370;
  const category = result.result.category
    ? `<text class="category" x="600" y="640" font-size="32">${renderLines(wrapText(result.result.category, 48).slice(0, 2), 600, 40)}</text>`
    : "";
  const secretY = result.result.category ? 725 : 685;
  const eventY = result.result.category ? 780 : 745;
  const brandY = result.result.category ? 850 : 825;
  const creditY = result.result.category ? 880 : 855;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${imageWidth}" height="${imageHeight}" viewBox="0 0 ${imageWidth} ${imageHeight}">
  <style>
    .ink{fill:#302a31;font-family:'Alegreya Sans',Arial,sans-serif}
    .soft{fill:#625a62;font-family:'Alegreya Sans',Arial,sans-serif}
    .hand{fill:#59475f;font-family:'Caveat',cursive;font-weight:700}
    .category{fill:#b34d40;font-family:'Alegreya Sans',Arial,sans-serif;font-weight:700;text-anchor:middle}
  </style>
  <rect width="1200" height="900" fill="#f6f0e9"/>
  <path d="M92 124 120 92h960l28 32v652l-28 32H120l-28-32Z" fill="#ece3eb" stroke="#ded5d2" stroke-width="4"/>
  <circle cx="600" cy="122" r="13" fill="#f6f0e9" stroke="#b7a4c0" stroke-width="4"/>
  <text class="ink" x="600" y="220" text-anchor="middle" font-size="32" font-weight="700" letter-spacing="5">YOUR GIFT GOES TO</text>
  <path d="M330 260h540" stroke="#ded5d2" stroke-width="3"/>
  <text class="hand" x="600" y="${recipientStartY}" text-anchor="middle" font-size="112">${renderLines(recipientLines, 600, 112)}</text>
  ${category}
  <text class="soft" x="600" y="${secretY}" text-anchor="middle" font-size="27">Keep it a secret until the event.</text>
  <text class="soft" x="600" y="${eventY}" text-anchor="middle" font-size="24">${renderLines(eventLines, 600, 32)}</text>
  <text class="ink" x="600" y="${brandY}" text-anchor="middle" font-size="30" font-weight="700">Bunutan</text>
  <text class="soft" x="600" y="${creditY}" text-anchor="middle" font-size="22">app made with love by ProjectOrion</text>
</svg>`;
}

export async function downloadParticipantResultImage(result: ParticipantResultContext): Promise<void> {
  const sourceUrl = URL.createObjectURL(
    new Blob([createParticipantResultSvg(result)], { type: "image/svg+xml;charset=utf-8" }),
  );

  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("Your result image could not be prepared."));
      image.src = sourceUrl;
    });

    const canvas = document.createElement("canvas");
    canvas.width = imageWidth;
    canvas.height = imageHeight;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Image saving is not supported in this browser.");
    context.drawImage(image, 0, 0, imageWidth, imageHeight);

    const png = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Your result image could not be saved."));
      }, "image/png");
    });

    const downloadUrl = URL.createObjectURL(png);
    const link = document.createElement("a");
    link.href = downloadUrl;
    link.download = "bunutan-result.png";
    link.hidden = true;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 60_000);
  } finally {
    URL.revokeObjectURL(sourceUrl);
  }
}
