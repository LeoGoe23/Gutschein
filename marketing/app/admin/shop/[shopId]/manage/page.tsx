import AdminShopManagePage from './AdminShopManagePage';

type RouteProps = { params: Promise<{ shopId: string }> };

export default async function AdminShopManageRoute({ params }: RouteProps) {
  const { shopId } = await params;
  return <AdminShopManagePage shopId={shopId} />;
}