import EventDetail from "./event-detail";

export default async function EventPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { id } = await params;
  const { tab } = await searchParams;
  return <EventDetail key={id + tab} id={id} tab={tab ?? ""} />;
}
