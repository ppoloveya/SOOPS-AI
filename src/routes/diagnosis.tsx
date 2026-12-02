import { createFileRoute } from "@tanstack/react-router";
import { DeviceFrame } from "@/components/solvera/DeviceFrame";
import { SkinDiagnosis } from "@/components/solvera/SkinDiagnosis";

/** 데모데이 시연용 AI 피부 진단 페이지. 고객용 첫 화면에서는 연결하지 않는다. */
export const Route = createFileRoute("/diagnosis")({
  component: Page,
  head: () => ({
    meta: [
      { title: "SOOPSAI AI 피부 진단 — 시연" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
});

function Page() {
  return (
    <DeviceFrame>
      <SkinDiagnosis />
    </DeviceFrame>
  );
}
