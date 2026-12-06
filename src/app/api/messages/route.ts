// app/api/messages/route.ts
import { NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// GET: Fetch messages for the Inbox
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const currentUserId = searchParams.get('userId'); // Pass this from your frontend

    const messages = await prisma.message.findMany({
      where: {
        // Uncomment and use this when you have authentication working:
        // OR: [
        //   { receiverKey: currentUserId },
        //   { senderKey: currentUserId }
        // ]
      },
      orderBy: { 
        createdAt: 'desc' // MUST match your schema exactly
      },
      take: 20,
    });
    
    return NextResponse.json(messages);
  } catch (error) {
    console.error("GET Error:", error);
    return NextResponse.json({ error: 'Failed to fetch inbox' }, { status: 500 });
  }
}

// POST: Send a new message
export async function POST(request: Request) {
  try {
    const body = await request.json();

    // Basic validation to prevent Prisma crashes
    if (!body.content || !body.senderKey || !body.receiverKey) {
        return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    const newMessage = await prisma.message.create({
      data: {
        postId: body.postId || null,
        senderKey: body.senderKey,
        senderName: body.senderName || 'Anonymous', // Fallback
        receiverKey: body.receiverKey,
        content: body.content,
      },
    });

    return NextResponse.json(newMessage, { status: 201 });

  } catch (error) {
    console.error("POST Error:", error);
    return NextResponse.json({ error: 'Failed to send message' }, { status: 500 });
  }
}