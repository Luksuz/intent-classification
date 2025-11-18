import { NextRequest, NextResponse } from 'next/server';
import { getIntents, addIntent, updateIntent, deleteIntent } from '@/lib/intents';
import { IntentConfig } from '@/lib/intents';

export async function GET() {
  try {
    const intents = await getIntents();
    return NextResponse.json({ intents });
  } catch (error) {
    console.error('Error loading intents:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Internal server error' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const intent: IntentConfig = await request.json();
    await addIntent(intent);
    const intents = await getIntents();
    return NextResponse.json({ intents, message: 'Intent added successfully' });
  } catch (error) {
    console.error('Error adding intent:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Internal server error' },
      { status: 400 }
    );
  }
}

export async function PUT(request: NextRequest) {
  try {
    const { name, intent }: { name: string; intent: IntentConfig } = await request.json();
    await updateIntent(name, intent);
    const intents = await getIntents();
    return NextResponse.json({ intents, message: 'Intent updated successfully' });
  } catch (error) {
    console.error('Error updating intent:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Internal server error' },
      { status: 400 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const name = searchParams.get('name');
    if (!name) {
      return NextResponse.json({ error: 'Intent name is required' }, { status: 400 });
    }
    await deleteIntent(name);
    const intents = await getIntents();
    return NextResponse.json({ intents, message: 'Intent deleted successfully' });
  } catch (error) {
    console.error('Error deleting intent:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Internal server error' },
      { status: 400 }
    );
  }
}

