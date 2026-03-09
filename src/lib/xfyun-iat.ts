import crypto from "node:crypto";

const DEFAULT_WS_URL = "wss://iat-api.xfyun.cn/v2/iat";
const FRAME_SIZE = 1280;
const FRAME_INTERVAL_MS = 40;

export type XfyunIatConfig = {
  wsUrl: string;
  appId: string;
  apiKey: string;
  apiSecret: string;
};

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildAuthorizedUrl({ wsUrl, apiKey, apiSecret }: Pick<XfyunIatConfig, "wsUrl" | "apiKey" | "apiSecret">) {
  const url = new URL(wsUrl || DEFAULT_WS_URL);
  const host = url.host;
  const date = new Date().toUTCString();
  const requestLine = `GET ${url.pathname} HTTP/1.1`;
  const signatureOrigin = `host: ${host}\ndate: ${date}\n${requestLine}`;
  const signature = crypto.createHmac("sha256", apiSecret).update(signatureOrigin).digest("base64");
  const authorizationOrigin = `api_key="${apiKey}", algorithm="hmac-sha256", headers="host date request-line", signature="${signature}"`;
  const authorization = Buffer.from(authorizationOrigin).toString("base64");

  url.searchParams.set("authorization", authorization);
  url.searchParams.set("date", date);
  url.searchParams.set("host", host);

  return url.toString();
}

function looksLikeWav(buffer: Buffer) {
  return buffer.length > 12 && buffer.subarray(0, 4).toString("ascii") === "RIFF";
}

function extractWavPcm(buffer: Buffer) {
  let offset = 12;

  while (offset + 8 <= buffer.length) {
    const chunkId = buffer.subarray(offset, offset + 4).toString("ascii");
    const chunkSize = buffer.readUInt32LE(offset + 4);
    const dataStart = offset + 8;

    if (chunkId === "data") {
      return buffer.subarray(dataStart, dataStart + chunkSize);
    }

    offset = dataStart + chunkSize + (chunkSize % 2);
  }

  return buffer;
}

export function normalizeAudioToPcm(buffer: Buffer, mimeType: string) {
  if (mimeType.includes("wav") || looksLikeWav(buffer)) {
    return extractWavPcm(buffer);
  }

  return buffer;
}

function parseTranscriptPart(result: unknown) {
  if (!result || typeof result !== "object") return { sn: 0, text: "", status: 1 };

  const record = result as {
    sn?: number;
    ws?: Array<{ cw?: Array<{ w?: string }> }>;
    status?: number;
  };

  const text = Array.isArray(record.ws)
    ? record.ws
        .map((item) => (Array.isArray(item.cw) ? item.cw.map((entry) => entry.w ?? "").join("") : ""))
        .join("")
    : "";

  return {
    sn: record.sn ?? 0,
    text,
    status: record.status ?? 1,
  };
}

export async function testXfyunIatConnection(config: XfyunIatConfig) {
  const authorizedUrl = buildAuthorizedUrl(config);

  return new Promise<{ ok: boolean; message: string }>((resolve) => {
    const socket = new WebSocket(authorizedUrl);
    const timeout = setTimeout(() => {
      try {
        socket.close();
      } catch {
        // ignore close failure
      }
      resolve({ ok: false, message: "连接讯飞 IAT 超时，请检查网络或 WebSocket 地址。" });
    }, 8000);

    socket.addEventListener("open", () => {
      clearTimeout(timeout);
      socket.close();
      resolve({ ok: true, message: "讯飞 IAT WebSocket 握手成功。" });
    });

    socket.addEventListener("error", () => {
      clearTimeout(timeout);
      resolve({ ok: false, message: "讯飞 IAT 连接失败，请检查 APPID、APIKey 和 APISecret。" });
    });

    socket.addEventListener("message", (event) => {
      try {
        const payload = JSON.parse(String(event.data)) as { code?: number; message?: string };
        if (payload.code && payload.code !== 0) {
          clearTimeout(timeout);
          socket.close();
          resolve({ ok: false, message: payload.message || `讯飞 IAT 返回错误 ${payload.code}` });
        }
      } catch {
        // ignore non-json probes
      }
    });
  });
}

export async function transcribeWithXfyunIat(config: XfyunIatConfig, pcmBuffer: Buffer) {
  const authorizedUrl = buildAuthorizedUrl(config);

  return new Promise<string>((resolve, reject) => {
    const socket = new WebSocket(authorizedUrl);
    const fragments = new Map<number, string>();
    let finished = false;

    const finish = (value: string) => {
      if (finished) return;
      finished = true;
      try {
        socket.close();
      } catch {
        // ignore close failure
      }
      resolve(value.trim());
    };

    const fail = (error: Error) => {
      if (finished) return;
      finished = true;
      try {
        socket.close();
      } catch {
        // ignore close failure
      }
      reject(error);
    };

    const timeout = setTimeout(() => {
      fail(new Error("讯飞 IAT 转写超时。"));
    }, 45000);

    socket.addEventListener("open", () => {
      void (async () => {
        const chunks: Buffer[] = [];
        for (let offset = 0; offset < pcmBuffer.length; offset += FRAME_SIZE) {
          chunks.push(pcmBuffer.subarray(offset, Math.min(offset + FRAME_SIZE, pcmBuffer.length)));
        }

        if (chunks.length === 0) {
          socket.send(
            JSON.stringify({
              common: { app_id: config.appId },
              business: { language: "zh_cn", domain: "iat", accent: "mandarin", vad_eos: 5000, ptt: 1 },
              data: { status: 2, format: "audio/L16;rate=16000", encoding: "raw", audio: "" },
            }),
          );
          return;
        }

        socket.send(
          JSON.stringify({
            common: { app_id: config.appId },
            business: { language: "zh_cn", domain: "iat", accent: "mandarin", vad_eos: 5000, ptt: 1 },
            data: {
              status: 0,
              format: "audio/L16;rate=16000",
              encoding: "raw",
              audio: chunks[0].toString("base64"),
            },
          }),
        );

        for (let index = 1; index < chunks.length; index += 1) {
          await sleep(FRAME_INTERVAL_MS);
          socket.send(
            JSON.stringify({
              data: {
                status: 1,
                format: "audio/L16;rate=16000",
                encoding: "raw",
                audio: chunks[index].toString("base64"),
              },
            }),
          );
        }

        await sleep(FRAME_INTERVAL_MS);
        socket.send(
          JSON.stringify({
            data: {
              status: 2,
              format: "audio/L16;rate=16000",
              encoding: "raw",
              audio: "",
            },
          }),
        );
      })().catch((error) => {
        fail(error instanceof Error ? error : new Error("讯飞 IAT 推流失败。"));
      });
    });

    socket.addEventListener("message", (event) => {
      try {
        const payload = JSON.parse(String(event.data)) as {
          code?: number;
          message?: string;
          data?: { result?: unknown; status?: number };
        };

        if (payload.code && payload.code !== 0) {
          clearTimeout(timeout);
          fail(new Error(payload.message || `讯飞 IAT 返回错误 ${payload.code}`));
          return;
        }

        const parsed = parseTranscriptPart(payload.data?.result);
        if (parsed.text) {
          fragments.set(parsed.sn, parsed.text);
        }

        const status = payload.data?.status ?? parsed.status;
        if (status === 2) {
          clearTimeout(timeout);
          const transcript = [...fragments.entries()]
            .sort((left, right) => left[0] - right[0])
            .map((item) => item[1])
            .join("");
          finish(transcript);
        }
      } catch (error) {
        clearTimeout(timeout);
        fail(error instanceof Error ? error : new Error("讯飞 IAT 结果解析失败。"));
      }
    });

    socket.addEventListener("error", () => {
      clearTimeout(timeout);
      fail(new Error("讯飞 IAT WebSocket 连接失败。"));
    });

    socket.addEventListener("close", () => {
      clearTimeout(timeout);
      if (!finished) {
        const transcript = [...fragments.entries()]
          .sort((left, right) => left[0] - right[0])
          .map((item) => item[1])
          .join("");

        if (transcript) {
          finish(transcript);
        } else {
          fail(new Error("讯飞 IAT 没有返回可用文本。"));
        }
      }
    });
  });
}