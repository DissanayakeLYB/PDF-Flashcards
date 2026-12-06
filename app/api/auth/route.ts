import { cookies } from "next/headers";
import { AUTH_COOKIE, isAuthed, passwordMatches, sessionCookie } from "@/lib/auth";

export const runtime = "nodejs";

export async function GET() {
  return Response.json({ authed: await isAuthed() });
}

export async function POST(request: Request) {
  if (!process.env.APP_PASSWORD) {
    return Response.json(
      { error: "APP_PASSWORD is not set on the server." },
      { status: 500 },
    );
  }

  let password = "";
  try {
    const body = await request.json();
    password = typeof body?.password === "string" ? body.password : "";
  } catch {
    return Response.json({ error: "Send a password." }, { status: 400 });
  }

  if (!passwordMatches(password)) {
    return Response.json({ error: "That password is not correct." }, { status: 401 });
  }

  (await cookies()).set(sessionCookie());
  return Response.json({ authed: true });
}

export async function DELETE() {
  (await cookies()).delete(AUTH_COOKIE);
  return Response.json({ authed: false });
}
