import { createFileRoute } from "@tanstack/react-router";
import { DeviceFrame } from "@/components/solvera/DeviceFrame";
import { SkinDiagnosis } from "@/components/solvera/SkinDiagnosis";

/** AI 피부 진단 페이지. 첫 화면의 "AI 피부 진단 받기" 버튼으로 들어온다. */
export const Route = createFileRoute("/diagnosis")({
  component: Page,
  head: () => ({
    meta: [
      { title: "SOOPSAI AI 피부 진단" },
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
