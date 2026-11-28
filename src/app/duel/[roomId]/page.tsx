import { DuelRoomClient } from "@/components/duel/DuelClient";

export default async function DuelRoomPage({
  params,
}: {
  params: Promise<{ roomId: string }>;
}) {
  const { roomId } = await params;
  return <DuelRoomClient roomId={roomId} />;
}
