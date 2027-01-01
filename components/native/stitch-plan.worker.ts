import { stitchPlans } from "@/lib/stitch-planner";

self.onmessage = (event: MessageEvent<Parameters<typeof stitchPlans>>) => {
  self.postMessage(stitchPlans(...event.data));
};