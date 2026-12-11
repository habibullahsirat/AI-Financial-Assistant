import { connection } from "next/server";
import { cookies } from "next/headers";
import { AiAssistant } from "@/components/ai/ai-assistant";
import "./ai-assistant.css";

export default async function AiAssistantPage() {
  await connection();
  const consented = (await cookies()).get("fintrack-ai-privacy-consent")?.value === "accepted-v1";
  return <AiAssistant initialConsent={consented} />;
}
