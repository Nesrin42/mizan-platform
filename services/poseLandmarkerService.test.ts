import { describe, expect, it } from "vitest";
import { disableMediaPipeTelemetry } from "./poseLandmarkerService";

describe("poseLandmarkerService telemetri koruması", () => {
  it("MediaPipe dahili telemetri zamanlayıcısını ve kuyruğunu devre dışı bırakır", () => {
    let flushedCount = 0;
    const timer = setInterval(() => {}, 60_000);
    const mockLandmarker = {
      o: {
        m: {
          i: ["evt-1", "evt-2"],
          h: timer,
          l: "",
          flush: () => {
            flushedCount += 1;
          },
          close: () => {
            flushedCount += 1;
          },
        },
      },
    };

    disableMediaPipeTelemetry(mockLandmarker);

    expect(mockLandmarker.o.m.i).toEqual([]);
    expect((mockLandmarker.o.m as { error?: Error }).error).toBeInstanceOf(
      Error
    );
    mockLandmarker.o.m.flush();
    mockLandmarker.o.m.close();
    expect(flushedCount).toBe(0);
  });
});
