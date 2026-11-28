import { NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { id, type } = body;

    if (type === 'post') {
      await prisma.post.update({ where: { id }, data: { likes: { increment: 1 } } });
    } else if (type === 'comment') {
      await prisma.comment.update({ where: { id }, data: { likes: { increment: 1 } } });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: 'Failed to like' }, { status: 500 });
  }
}