import {
  fitThumbnailText,
  thumbnailFacts,
  THUMBNAIL_SIZES,
  THUMBNAIL_TEMPLATES,
  type ThumbnailFacts,
  type ThumbnailFormat,
  type ThumbnailTemplate,
} from "./model";

const logos = new Map<string, Promise<HTMLImageElement>>();
function localLogo(dark: boolean) {
  const path = dark ? "/brand/career-alerts-dark.png" : "/brand/career-alerts-light.png";
  let pending = logos.get(path);
  if (!pending) {
    pending = new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      const timer = window.setTimeout(() => fail(), 5000);
      const fail = () => {
        window.clearTimeout(timer);
        image.onload = null;
        image.onerror = null;
        image.src = "";
        logos.delete(path);
        reject(new Error("Local brand asset unavailable."));
      };
      image.onload = () => {
        window.clearTimeout(timer);
        image.onload = null;
        image.onerror = null;
        resolve(image);
      };
      image.onerror = fail;
      image.src = path;
    });
    logos.set(path, pending);
  }
  return pending;
}

function box(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  radius = 20,
) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();
}
function line(ctx: CanvasRenderingContext2D, points: number[][], color: string, width = 4) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
}
function circle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

// Original geometric artwork. No stock assets, company logos or implied hiring claims.
function artwork(
  ctx: CanvasRenderingContext2D,
  template: ThumbnailTemplate,
  x: number,
  y: number,
  scale: number,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  if (template === "it") {
    line(
      ctx,
      [
        [25, 220],
        [25, 120],
        [115, 120],
        [115, 35],
        [240, 35],
      ],
      "#2c616d",
      3,
    );
    box(ctx, 36, 65, 208, 152, "#174253", 16);
    box(ctx, 49, 78, 182, 125, "#0a263e", 10);
    ["#00b77a", "#8ce4c5", "#52798a"].forEach((c, i) => circle(ctx, 65 + i * 17, 94, 4, c));
    line(
      ctx,
      [
        [90, 122],
        [75, 137],
        [90, 152],
      ],
      "#9deccf",
      5,
    );
    line(
      ctx,
      [
        [177, 122],
        [192, 137],
        [177, 152],
      ],
      "#9deccf",
      5,
    );
    line(
      ctx,
      [
        [145, 119],
        [126, 156],
      ],
      "#00b77a",
      5,
    );
    box(ctx, 78, 175, 122, 6, "#315c6a", 3);
    circle(ctx, 25, 220, 13, "#00b77a");
    circle(ctx, 240, 35, 13, "#9deccf");
  } else if (template === "freshers") {
    box(ctx, 25, 189, 68, 55, "#b0ddca", 10);
    box(ctx, 96, 140, 68, 104, "#6db99a", 10);
    box(ctx, 167, 87, 68, 157, "#07865d", 10);
    line(
      ctx,
      [
        [36, 154],
        [110, 97],
        [186, 40],
        [231, 40],
      ],
      "#0b3447",
      7,
    );
    line(
      ctx,
      [
        [215, 23],
        [234, 40],
        [215, 57],
      ],
      "#0b3447",
      7,
    );
    circle(ctx, 38, 154, 13, "#0b3447");
    circle(ctx, 111, 97, 13, "#0b3447");
    circle(ctx, 111, 97, 5, "#d9f7e8");
  } else if (template === "finance") {
    [58, 112, 166, 220].forEach((y) =>
      line(
        ctx,
        [
          [20, y],
          [248, y],
        ],
        "#294657",
        2,
      ),
    );
    [45, 98, 151, 204].forEach((x) =>
      line(
        ctx,
        [
          [x, 34],
          [x, 240],
        ],
        "#294657",
        2,
      ),
    );
    box(ctx, 40, 153, 35, 69, "#447c7a", 6);
    box(ctx, 99, 117, 35, 105, "#70bda2", 6);
    box(ctx, 158, 76, 35, 146, "#b2ead4", 6);
    line(
      ctx,
      [
        [32, 130],
        [88, 104],
        [145, 64],
        [225, 34],
      ],
      "#dfbc7c",
      5,
    );
    circle(ctx, 220, 201, 35, "#dfbc7c");
    circle(ctx, 220, 201, 23, "#0a263e");
    line(
      ctx,
      [
        [220, 187],
        [220, 215],
      ],
      "#dfbc7c",
      4,
    );
  } else if (template === "support") {
    box(ctx, 12, 35, 171, 97, "#c6f4de", 24);
    line(
      ctx,
      [
        [40, 69],
        [142, 69],
      ],
      "#71aa98",
      7,
    );
    line(
      ctx,
      [
        [40, 92],
        [110, 92],
      ],
      "#71aa98",
      7,
    );
    line(
      ctx,
      [
        [51, 128],
        [51, 148],
        [76, 130],
      ],
      "#c6f4de",
      8,
    );
    box(ctx, 93, 147, 156, 81, "#064c49", 24);
    [129, 170, 211].forEach((x) => circle(ctx, x, 187, 7, "#8ee9c0"));
    ctx.strokeStyle = "#8ee9c0";
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(211, 74, 32, Math.PI, 0);
    ctx.stroke();
    box(ctx, 175, 68, 13, 30, "#8ee9c0", 6);
    box(ctx, 235, 68, 13, 30, "#8ee9c0", 6);
  } else {
    line(
      ctx,
      [
        [127, 239],
        [127, 162],
        [54, 109],
        [54, 43],
      ],
      "#779d8c",
      8,
    );
    line(
      ctx,
      [
        [127, 162],
        [207, 109],
        [207, 43],
      ],
      "#007c60",
      8,
    );
    [
      [54, 43],
      [207, 43],
      [127, 239],
    ].forEach(([x, y]) => {
      circle(ctx, x, y, 20, "#0b3447");
      circle(ctx, x, y, 8, "#b8e4cc");
    });
    box(ctx, 88, 108, 77, 63, "#d5e7d7", 16);
    line(
      ctx,
      [
        [110, 139],
        [124, 153],
        [146, 126],
      ],
      "#007c60",
      6,
    );
    circle(ctx, 242, 171, 10, "#cfac77");
    circle(ctx, 22, 196, 7, "#cfac77");
  }
  ctx.restore();
}

function renderCompanyThumbnail(
  canvas: HTMLCanvasElement,
  company: string,
  template: ThumbnailTemplate,
) {
  canvas.width = THUMBNAIL_SIZES.website.width;
  canvas.height = THUMBNAIL_SIZES.website.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is unavailable.");
  const backgrounds = {
    it: "#edf2f8",
    freshers: "#e8f6ee",
    finance: "#f4f1e8",
    support: "#e8f3f1",
    internships: "#f1eef7",
  };
  ctx.fillStyle = backgrounds[template];
  ctx.fillRect(0, 0, 1200, 675);
  const gradient = ctx.createLinearGradient(0, 0, 1200, 675);
  gradient.addColorStop(0, "#ffffff50");
  gradient.addColorStop(1, "#ffffff00");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 1200, 675);
  circle(ctx, 1030, 338, 146, "#ffffff60");
  artwork(ctx, template, 944, 247, 0.65);
  const layout = fitThumbnailText(company, 780, 3, 96, 44, (part, size) => {
    ctx.font = `600 ${size}px Arial, Helvetica, sans-serif`;
    return ctx.measureText(part).width;
  });
  ctx.save();
  ctx.beginPath();
  ctx.rect(72, 100, 780, 475);
  ctx.clip();
  ctx.fillStyle = "#132f43";
  ctx.font = `600 ${layout.fontSize}px Arial, Helvetica, sans-serif`;
  ctx.textBaseline = "top";
  const top = (675 - layout.lines.length * layout.lineHeight) / 2;
  layout.lines.forEach((part, i) => ctx.fillText(part, 72, top + i * layout.lineHeight));
  ctx.restore();
  return { abbreviated: layout.abbreviated };
}

export async function renderJobThumbnail(
  canvas: HTMLCanvasElement,
  input: ThumbnailFacts,
  template: ThumbnailTemplate,
  format: ThumbnailFormat,
) {
  const { facts, abbreviated: inputAbbreviated } = thumbnailFacts(input);
  if (!facts.company_name || !facts.job_title)
    throw new Error("Company and job title are required.");
  const config = THUMBNAIL_TEMPLATES.find((t) => t.id === template);
  if (!config) throw new Error("Unsupported template.");
  // Compact website graphics contain only the company name and original category art.
  // Do not even load a branding asset for these thumbnails.
  if (format === "website") return renderCompanyThumbnail(canvas, facts.company_name, template);
  const dark = config.tone === "dark";
  const logo = await localLogo(dark);
  const size = THUMBNAIL_SIZES[format];
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is unavailable.");
  const square = format === "social";
  const height = square ? 1200 : 675;
  ctx.scale(size.width / 1200, size.width / 1200);
  const backgrounds = {
    it: "#09283f",
    freshers: "#e7f6ed",
    finance: "#102b3d",
    support: "#087261",
    internships: "#f5f3e8",
  };
  ctx.fillStyle = backgrounds[template];
  ctx.fillRect(0, 0, 1200, height);
  const gradient = ctx.createLinearGradient(670, 0, 1200, height);
  gradient.addColorStop(0, dark ? "#ffffff00" : "#ffffff00");
  gradient.addColorStop(1, dark ? "#7ce3b81c" : "#00a66c18");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 1200, height);
  circle(ctx, 1170, square ? 340 : 310, square ? 185 : 224, dark ? "#ffffff05" : "#00845a08");
  ctx.drawImage(
    logo,
    square ? 64 : 52,
    square ? 50 : 40,
    square ? 240 : 220,
    ((square ? 240 : 220) * 129) / 720,
  );
  if (!square) artwork(ctx, template, 875, 198, 1);
  const primary = dark ? "#f3fcf8" : "#0b293e";
  const secondary = dark ? "#b9d8cd" : "#48685f";
  const left = square ? 64 : 52;
  ctx.fillStyle = config.accent;
  ctx.font = "600 17px Arial, Helvetica, sans-serif";
  ctx.fillText("CAREER OPPORTUNITY", left, square ? 191 : 126);
  let abbreviated = inputAbbreviated;
  const text = (
    value: string,
    x: number,
    y: number,
    width: number,
    maxLines: number,
    max: number,
    min: number,
    color: string,
    weight: number,
  ) => {
    const layout = fitThumbnailText(value, width, maxLines, max, min, (part, size) => {
      ctx.font = `${weight} ${size}px Arial, Helvetica, sans-serif`;
      return ctx.measureText(part).width;
    });
    abbreviated ||= layout.abbreviated;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, width, layout.lineHeight * maxLines + 4);
    ctx.clip();
    ctx.fillStyle = color;
    ctx.font = `${weight} ${layout.fontSize}px Arial, Helvetica, sans-serif`;
    ctx.textBaseline = "top";
    layout.lines.forEach((part, i) => ctx.fillText(part, x, y + i * layout.lineHeight));
    ctx.restore();
    return y + layout.lines.length * layout.lineHeight;
  };
  const companyBottom = text(
    facts.company_name,
    left,
    square ? 226 : 160,
    square ? 1072 : 760,
    2,
    square ? 40 : 30,
    24,
    secondary,
    500,
  );
  const titleBottom = text(
    facts.job_title,
    left,
    companyBottom + (square ? 42 : 24),
    square ? 1072 : 760,
    square ? 4 : 3,
    square ? 80 : 62,
    square ? 46 : 34,
    primary,
    700,
  );
  if (square) {
    const scale = Math.min(1.45, (930 - titleBottom - 40) / 280);
    artwork(
      ctx,
      template,
      1200 - left - 260 * scale,
      titleBottom + (950 - titleBottom - 280 * scale) / 2,
      scale,
    );
  }
  const chips = [
    ["LOCATION", facts.location],
    ["EXPERIENCE", facts.experience],
  ].filter(([, value]) => value);
  chips.forEach(([label, value], i) => {
    const x = left + i * (square ? 550 : 572);
    const y = square ? 980 : 520;
    const width = square ? 522 : 524;
    box(ctx, x, y, width, square ? 110 : 90, dark ? "#ffffff0c" : "#ffffffa6", 16);
    ctx.fillStyle = secondary;
    ctx.font = "600 13px Arial, Helvetica, sans-serif";
    ctx.fillText(label, x + 20, y + 25);
    text(value, x + 20, y + 38, width - 40, 2, square ? 25 : 22, 17, primary, 500);
  });
  line(
    ctx,
    [
      [left, height - 47],
      [1200 - left, height - 47],
    ],
    dark ? "#ffffff20" : "#0b293e20",
    1,
  );
  ctx.font = "500 15px Arial, Helvetica, sans-serif";
  ctx.fillStyle = secondary;
  ctx.fillText("careeralerts.co.in", left, height - 21);
  return { abbreviated };
}

export function encodeThumbnail(
  canvas: HTMLCanvasElement,
  mime: "image/png" | "image/webp",
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob || blob.type !== mime)
          reject(new Error("This browser cannot export the selected format."));
        else resolve(blob);
      },
      mime,
      mime === "image/webp" ? 0.86 : undefined,
    );
  });
}
