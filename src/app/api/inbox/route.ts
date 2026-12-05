export async function POST(request: Request) {
  try {
    const body = await request.json();
    
    const message = await prisma.directMessage.create({
      data: {
        postId: body.postId || null, 
        senderKey: body.senderKey,
        senderName: body.senderName || 'Anonymous', // <-- THIS SAVES THE NAME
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
