// app/api/messages/route.ts
import { NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export async function GET() {
  // Fetch your message threads here. 
  // Example: Get the latest messages for the current user.
  const messages = await prisma.message.findMany({
    orderBy: { createdAt: 'desc' },
    take: 20,
    // where: { receiverId: currentUserId } 
  });
  
  return NextResponse.json(messages);
}
