import { runPublicAction } from '@/server/public-api';

export async function POST(request: Request, { params }: { params: Promise<{ action: string }> }) {
  return runPublicAction((await params).action, request);
}
