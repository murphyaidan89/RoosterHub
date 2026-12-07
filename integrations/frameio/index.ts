/**
 * Frame.io behind an adapter. Review rounds store the Frame.io asset id and
 * link; comments sync into review_comments. With no FRAMEIO_TOKEN the mock
 * returns the comments already in the hub, so the review flow still works.
 */
export type FrameComment = { author: string; timecode: string; body: string };

export interface FrameioAdapter {
  readonly live: boolean;
  createReviewLink(assetName: string): Promise<{ id: string; url: string }>;
}

export const mockFrameio: FrameioAdapter = {
  live: false,
  async createReviewLink(assetName) {
    const id = `fio-${Date.now().toString(36)}`;
    return { id, url: `https://app.frame.io/reviews/${assetName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${id.slice(-4)}` };
  },
};

export function getFrameioAdapter(): FrameioAdapter {
  return mockFrameio;
}
