import Container from "../components/ui/Container";
import DataState from "../components/ui/DataState";
import OrderListItem from "../components/orders/OrderListItem";
import { useOrders } from "../hooks/useOrders";
import { useLanguage } from "../context/LanguageContext";
import { useSeo } from "../hooks/useSeo";

export default function OrdersListPage() {
  const { t } = useLanguage();
  const { orders, loading, error } = useOrders();

  useSeo({ title: `${t("ordersPage.title")} | ${t("brand.name")}`, noindex: true });

  return (
    <div className="py-10 sm:py-16">
      <Container>
        <h1 className="text-3xl text-[var(--color-ink)] sm:text-4xl">{t("ordersPage.title")}</h1>

        <div className="mt-8">
          <DataState
            loading={loading}
            error={error}
            isEmpty={orders.length === 0}
            emptyTitle={t("ordersPage.emptyTitle")}
            emptyBody={t("ordersPage.emptyBody")}
          >
            <div className="flex flex-col gap-4">
              {orders.map((order) => (
                <OrderListItem key={order.id} order={order} />
              ))}
            </div>
          </DataState>
        </div>
      </Container>
    </div>
  );
}
