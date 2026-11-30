import { NextRequest } from "next/server";
import prisma from "@/src/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/src/app/api/auth/[...nextauth]/route";

export async function getChatUser(req: NextRequest) {
  let userId: number | null = null;
  const sessionCookie = req.cookies.get("cleanmate_session")?.value;
  if (sessionCookie) {
    const parsedId = parseInt(sessionCookie, 10);
    if (!isNaN(parsedId)) userId = parsedId;
  }

  if (!userId) {
    const nextAuthSession = await getServerSession(authOptions);
    if (nextAuthSession?.user?.id) {
      const parsedId = parseInt(nextAuthSession.user.id, 10);
      if (!isNaN(parsedId)) userId = parsedId;
    } else if (nextAuthSession?.user?.email) {
      const userByEmail = await prisma.user.findUnique({
        where: { email: nextAuthSession.user.email },
        select: { id: true },
      });
      if (userByEmail) userId = userByEmail.id;
    }
  }

  if (!userId) return null;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      fullName: true,
      email: true,
      phone: true,
      role: true,
      image: true,
      isActive: true,
      shopId: true,
      shops: { select: { id: true, name: true } },
    },
  });

  if (!user || !user.isActive) return null;
  return user;
}
