import Planner from '@/components/admin/Planner'

export default async function DailyContentPage({ searchParams }: { searchParams: Promise<{ dia?: string }> }) {
  const { dia = '' } = await searchParams
  return <Planner day={/^\d{4}-\d\d-\d\d$/.test(dia) && Date.parse(dia) ? dia : undefined} />
}
