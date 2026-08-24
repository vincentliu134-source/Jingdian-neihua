import { compareReading } from "@jingdian/training";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const form = await request.formData();
  const reference = String(form.get("reference") ?? "");
  const transcript = String(form.get("transcript") ?? "");

  return NextResponse.json({
    transcript,
    ...compareReading(reference, transcript)
  });
}
