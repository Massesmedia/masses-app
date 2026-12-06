import { NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export const dynamic = 'force-dynamic'; // <--- THIS IS THE MAGIC FIX

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const key = searchParams.get('key');

  if (!key) return NextResponse.json({ error: 'Key required' }, { status: 400 });

  try {
    const received = await prisma.directMessage.findMany({
      where: { receiverKey: key },
      orderBy: { createdAt: 'desc' },
    });

    const sent = await prisma.directMessage.findMany({
      where: { senderKey: key },
      orderBy: { createdAt: 'desc' },
    });

    const allMessages = [...received, ...sent].sort((a, b) => 
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

    return NextResponse.json({ messages: allMessages });
  } catch (error) {
    console.error("INBOX GET ERROR:", error);
    return NextResponse.json({ error: 'Failed to fetch inbox' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    
    const message = await prisma.directMessage.create({
      data: {
        postId: body.postId || null, 
        senderKey: body.senderKey,
        senderName: body.senderName || 'Anonymous',
        receiverKey: body.receiverKey,
        content: body.content,
      },
    });
    return NextResponse.json(message, { status: 201 });
  } catch (error) {
    console.error("INBOX POST ERROR:", error);
    return NextResponse.json({ error: 'Failed to send message' }, { status: 500 });
  }
}