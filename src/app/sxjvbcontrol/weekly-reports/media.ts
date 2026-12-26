import { randomUUID } from "node:crypto";
import { prepareHomepageMedia } from "@/lib/homepage-media";

export class WeeklyUploadError extends Error {}

type Media = { id: string; contentType: string; body: Buffer };

// Skip ID3 metadata, then require consecutive MPEG Layer III frames.
export function isWeeklyMp3(bytes: Buffer) {
  let offset = 0;
  if (bytes.toString("ascii", 0, 3) === "ID3") {
    if (bytes.length < 10 || bytes.subarray(6, 10).some(v => v > 127)) return false;
    offset = 10 + bytes.subarray(6, 10).reduce((size, v) => size * 128 + v, 0);
    if (bytes[3] === 4 && (bytes[5] & 16)) offset += 10;
  }
  for (let frame = 0; frame < 3; frame++) {
    if (offset + 4 > bytes.length || bytes[offset] !== 255 || (bytes[offset + 1] & 230) !== 226) return false;
    const version = (bytes[offset + 1] >> 3) & 3;
    const rateIndex = bytes[offset + 2] >> 4;
    const frequencyIndex = (bytes[offset + 2] >> 2) & 3;
    if (version === 1 || rateIndex === 0 || rateIndex === 15 || frequencyIndex === 3) return false;
    const bitRate = (version === 3
      ? [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320]
      : [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160])[rateIndex];
    const sampleRate = [44100, 48000, 32000][frequencyIndex] / (version === 3 ? 1 : version === 2 ? 2 : 4);
    offset += Math.floor((version === 3 ? 144000 : 72000) * bitRate / sampleRate) + ((bytes[offset + 2] >> 1) & 1);
  }
  return offset <= bytes.length;
}

export async function weeklyUpload(file: File, kind: "audio" | "image", label: string): Promise<Media> {
  const id = randomUUID().replaceAll("-", "");
  if (kind === "audio") {
    if (file.size > 8 * 1024 * 1024) throw new WeeklyUploadError("背景音乐必须小于或等于 8 MB。");
    const body = Buffer.from(await file.arrayBuffer());
    if (!isWeeklyMp3(body)) throw new WeeklyUploadError("请上传有效的 MP3 文件。");
    return { id, contentType: "audio/mpeg", body };
  }
  try {
    if (file.size > 5 * 1024 * 1024 || file.type.startsWith("video/") || /\.mp4$/i.test(file.name)) throw new Error();
    const media = await prepareHomepageMedia(file);
    if (media.contentType !== "image/webp") throw new Error();
    return { id, ...media };
  } catch {
    throw new WeeklyUploadError(`请检查「${label}」图片，支持 5 MB 以内的 PNG、JPG、WebP，压缩后不超过 1 MB。`);
  }
}
