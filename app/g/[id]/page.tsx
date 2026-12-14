import { Group } from "../../ui";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <Group id={(await params).id} />;
}
