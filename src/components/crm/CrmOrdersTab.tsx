import React, { useEffect, useMemo, useState } from 'react';
import { Plus, List, Columns, FileText, CheckCircle2, Trash2, X } from 'lucide-react';
import type {
  Contact,
  CurrencyCode,
  Cycle,
  FarmUnit,
  Order,
  OrderDestination,
  OrderItem,
  OrderStatus,
  OrderUnit,
  Tank,
} from '@/src/types';
import { useI18n } from '@/src/i18n';
import { createOrder, deleteOrder, markOrderStatus } from '@/src/services/firebase/crm';
import { listUnits } from '@/src/services/firebase/units';
import { exportOrderReceiptPdf } from '@/src/utils/pdfExport';

interface CrmOrdersTabProps {
  orders: Order[];
  contacts: Contact[];
  cycles: Cycle[];
  tanks: Tank[];
  usdToPyg: number;
  adminUid: string;
  onRefresh: () => Promise<void>;
}

const ORDER_STATUSES: OrderStatus[] = ['novo', 'separando', 'entregue', 'pago', 'cancelado'];

export function CrmOrdersTab({
  orders,
  contacts,
  cycles,
  tanks,
  usdToPyg,
  adminUid,
  onRefresh,
}: CrmOrdersTabProps) {
  const { t } = useI18n();
  const [view, setView] = useState<'list' | 'kanban'>('list');
  const [modalOpen, setModalOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const buyers = useMemo(() => {
    const comp = contacts.filter((c) => c.types.includes('comprador'));
    return comp.length > 0 ? comp : contacts;
  }, [contacts]);

  const contactsMap = useMemo(
    () => Object.fromEntries(contacts.filter((c) => c.id).map((c) => [c.id!, c])),
    [contacts]
  );
  const cyclesMap = useMemo(
    () => Object.fromEntries(cycles.filter((c) => c.id).map((c) => [c.id!, c])),
    [cycles]
  );
  const tanksMap = useMemo(
    () => Object.fromEntries(tanks.filter((tk) => tk.id).map((tk) => [tk.id!, tk])),
    [tanks]
  );

  const [units, setUnits] = useState<FarmUnit[]>([]);
  useEffect(() => {
    listUnits().then(setUnits).catch(() => setUnits([]));
  }, []);

  const publicTanks = useMemo(() => tanks.filter((tk) => tk.visibility !== 'interna'), [tanks]);
  const internalUnits = useMemo(() => units.filter((u) => u.visibility === 'interna'), [units]);
  const unitsMap = useMemo(
    () => Object.fromEntries(units.filter((u) => u.id).map((u) => [u.id!, u])),
    [units]
  );

  // New Order Form state
  const [destino, setDestino] = useState<OrderDestination>('ciclo_cotistas');
  const [unitId, setUnitId] = useState('unit-granja');
  const [contactId, setContactId] = useState(buyers[0]?.id || '');
  const [cycleId, setCycleId] = useState(cycles[0]?.id || '');
  const [tankId, setTankId] = useState(publicTanks[0]?.id || '');
  const [deliveryDate, setDeliveryDate] = useState(
    new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10)
  );
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<OrderItem[]>([
    { produto: 'Tilápia inteira fresca', especie: 'tilapia', quantidade: 100, unidade: 'kg', preco: 2.5 },
  ]);

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactId || items.length === 0) return;
    if (destino === 'ciclo_cotistas' && (!cycleId || !tankId)) return;
    if (destino === 'unidade_interna' && !unitId) return;
    setBusy(true);
    try {
      await createOrder({
        contactId,
        destino,
        unitId: destino === 'unidade_interna' ? unitId : null,
        cycleId: destino === 'ciclo_cotistas' ? cycleId : '',
        tankId: destino === 'ciclo_cotistas' ? tankId : '',
        deliveryDate,
        currency,
        usdToPyg,
        items,
        notes,
      });
      setModalOpen(false);
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleStatusChange = async (order: Order, nextStatus: OrderStatus) => {
    setBusy(true);
    try {
      const buyer = contactsMap[order.contactId];
      await markOrderStatus({
        order,
        newStatus: nextStatus,
        buyerName: buyer?.company || buyer?.name || 'Comprador CRM',
        usdToPyg,
        adminUid,
      });
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const statusTone = (st: OrderStatus) => {
    if (st === 'pago') return 'text-[#2BB673] bg-[#2BB673]/10';
    if (st === 'entregue') return 'text-[#0E7C86] bg-[#0E7C86]/10';
    if (st === 'separando') return 'text-[#F28C28] bg-[#F28C28]/10';
    if (st === 'cancelado') return 'text-[#E85D4A] bg-[#E85D4A]/10';
    return 'text-[#08324A] bg-[#08324A]/10';
  };

  const renderPdfButton = (order: Order) => {
    const buyer = contactsMap[order.contactId];
    return (
      <button
        type="button"
        onClick={() =>
          exportOrderReceiptPdf({
            order,
            buyerName: buyer?.company || buyer?.name || order.contactId,
            buyerDocument: buyer?.document,
            buyerCity: buyer?.city,
            buyerPhone: buyer?.whatsapp || buyer?.phone,
            cycleName:
              order.destino === 'unidade_interna'
                ? unitsMap[order.unitId || '']?.name || 'Unidade Interna'
                : cyclesMap[order.cycleId]?.name || order.cycleId,
            tankName:
              order.destino === 'unidade_interna'
                ? 'Caixa da Empresa'
                : tanksMap[order.tankId]?.name || order.tankId,
          })
        }
        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#0E7C86]/25 text-xs font-semibold text-[#08324A] cursor-pointer"
      >
        <FileText className="w-3.5 h-3.5 text-[#0E7C86]" />
        {t.phase4.crm.ordersModule.receiptPdfBtn}
      </button>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-white border border-[#0E7C86]/15">
          <button
            type="button"
            onClick={() => setView('list')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
              view === 'list' ? 'bg-[#08324A] text-white' : 'text-[#08324A]/70'
            }`}
          >
            <List className="w-3.5 h-3.5" />
            {t.phase4.crm.ordersModule.viewList}
          </button>
          <button
            type="button"
            onClick={() => setView('kanban')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
              view === 'kanban' ? 'bg-[#08324A] text-white' : 'text-[#08324A]/70'
            }`}
          >
            <Columns className="w-3.5 h-3.5" />
            {t.phase4.crm.ordersModule.viewKanban}
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            setContactId(buyers[0]?.id || '');
            setCycleId(cycles[0]?.id || '');
            setTankId(publicTanks[0]?.id || '');
            setUnitId(internalUnits[0]?.id || 'unit-granja');
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#F28C28] text-white text-xs font-semibold hover:bg-[#d97719] cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          {t.phase4.crm.ordersModule.newOrderBtn}
        </button>
      </div>

      <p className="text-xs text-[#08324A]/70 bg-[#FFF6E6] border border-[#F28C28]/25 rounded-2xl px-4 py-2.5">
        {t.phase4.crm.ordersModule.markPaidNote}
      </p>

      {view === 'list' ? (
        <div className="space-y-3">
          {orders.length === 0 ? (
            <div className="bg-white rounded-3xl p-8 text-center text-xs text-[#08324A]/60 border border-[#0E7C86]/15">
              {t.common.noResults}
            </div>
          ) : (
            orders.map((order) => {
              const buyer = contactsMap[order.contactId];
              return (
                <div
                  key={order.id}
                  className="bg-white rounded-3xl p-5 border border-[#0E7C86]/15 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`px-2.5 py-0.5 rounded-lg font-bold ${statusTone(order.status)}`}>
                        {t.phase4.crm.orderStatuses[order.status]}
                      </span>
                      <span className="font-bold text-sm text-[#08324A]">
                        {buyer?.company || buyer?.name || order.contactId}
                      </span>
                      {order.saleId && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2BB673]">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {t.phase4.crm.ordersModule.linkedSaleBadge}: {order.saleId}
                        </span>
                      )}
                      {order.ledgerEntryId && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0E7C86]">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Caixa da Empresa: {order.ledgerEntryId}
                        </span>
                      )}
                    </div>
                    <p className="text-[#08324A]/75">
                      {order.destino === 'unidade_interna'
                        ? `${unitsMap[order.unitId || '']?.name || order.unitId || 'Unidade Interna'} (Caixa da Empresa)`
                        : `${cyclesMap[order.cycleId]?.name || order.cycleId} · ${tanksMap[order.tankId]?.name || order.tankId}`}{' '}
                      · Entrega: {order.deliveryDate}
                    </p>
                    <p className="text-[#08324A]/70">
                      {order.items
                        .map((it) => `${it.produto} (${it.quantidade} ${it.unidade})`)
                        .join(' · ')}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <span className="font-display text-base font-bold text-[#0E7C86] tabular-nums">
                      US$ {order.totalUsd.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                    </span>
                    <select
                      disabled={busy}
                      value={order.status}
                      onChange={(e) => handleStatusChange(order, e.target.value as OrderStatus)}
                      className="px-3 py-1.5 rounded-xl border border-[#0E7C86]/25 bg-white font-semibold"
                    >
                      {ORDER_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {t.phase4.crm.orderStatuses[st]}
                        </option>
                      ))}
                    </select>
                    {renderPdfButton(order)}
                    {order.id && order.status !== 'pago' && (
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteOrder(order.id!);
                          await onRefresh();
                        }}
                        className="p-1.5 text-[#E85D4A] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : (
        <div className="flex gap-4 overflow-x-auto pb-4 items-start">
          {ORDER_STATUSES.map((st) => {
            const colOrders = orders.filter((o) => o.status === st);
            const sum = colOrders.reduce((acc, o) => acc + o.totalUsd, 0);
            return (
              <div
                key={st}
                className="w-68 shrink-0 bg-[#F5FAFA] rounded-2xl border border-[#0E7C86]/15 p-3 space-y-3"
              >
                <div className="flex items-center justify-between pb-2 border-b border-[#0E7C86]/12">
                  <span className="font-display text-xs font-bold text-[#08324A]">
                    {t.phase4.crm.orderStatuses[st]} ({colOrders.length})
                  </span>
                  <span className="text-[11px] font-bold text-[#0E7C86] tabular-nums">
                    US$ {sum.toLocaleString('en-US')}
                  </span>
                </div>
                <div className="space-y-2.5">
                  {colOrders.map((order) => {
                    const buyer = contactsMap[order.contactId];
                    return (
                      <div
                        key={order.id}
                        className="bg-white rounded-2xl p-3.5 border border-[#0E7C86]/15 space-y-2 text-xs"
                      >
                        <p className="font-bold text-[#08324A]">
                          {buyer?.company || buyer?.name || order.contactId}
                        </p>
                        <p className="text-[11px] text-[#08324A]/70 tabular-nums">
                          US$ {order.totalUsd.toLocaleString('en-US')} · {order.deliveryDate}
                        </p>
                        <select
                          disabled={busy}
                          value={order.status}
                          onChange={(e) => handleStatusChange(order, e.target.value as OrderStatus)}
                          className="w-full px-2 py-1 rounded-lg border border-[#0E7C86]/15 bg-[#F5FAFA]/70 text-[11px]"
                        >
                          {ORDER_STATUSES.map((opt) => (
                            <option key={opt} value={opt}>
                              → {t.phase4.crm.orderStatuses[opt]}
                            </option>
                          ))}
                        </select>
                        {renderPdfButton(order)}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* New Order Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-[#08324A]/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleCreateOrder}
            className="bg-white rounded-3xl max-w-2xl w-full p-6 shadow-xl space-y-4 text-xs my-8"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#08324A]">
                {t.phase4.crm.ordersModule.newOrderBtn}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-2 rounded-xl text-[#08324A]/60 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-[#08324A] mb-1">
                  {t.phase4.crm.ordersModule.buyerLabel}
                </label>
                <select
                  required
                  value={contactId}
                  onChange={(e) => setContactId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/20 bg-white"
                >
                  {buyers.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.company ? `${b.company} (${b.name})` : b.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-[#08324A] mb-1">
                  {t.phase4.crm.ordersModule.deliveryDateLabel}
                </label>
                <input
                  type="date"
                  required
                  value={deliveryDate}
                  onChange={(e) => setDeliveryDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/20"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium text-[#08324A] mb-1">
                  {t.phase5.crmOrdersExtra.destinoLabel}
                </label>
                <select
                  value={destino}
                  onChange={(e) => setDestino(e.target.value as OrderDestination)}
                  className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/20 bg-white font-semibold"
                >
                  <option value="ciclo_cotistas">{t.phase5.crmOrdersExtra.destinoCycle}</option>
                  <option value="unidade_interna">{t.phase5.crmOrdersExtra.destinoInternal}</option>
                </select>
              </div>
              {destino === 'ciclo_cotistas' ? (
                <>
                  <div>
                    <label className="block font-medium text-[#08324A] mb-1">
                      {t.phase4.crm.ordersModule.cycleLabel}
                    </label>
                    <select
                      required
                      value={cycleId}
                      onChange={(e) => setCycleId(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/20 bg-white"
                    >
                      {cycles.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium text-[#08324A] mb-1">
                      {t.phase4.crm.ordersModule.tankLabel}
                    </label>
                    <select
                      required
                      value={tankId}
                      onChange={(e) => setTankId(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/20 bg-white"
                    >
                      {publicTanks.map((tk) => (
                        <option key={tk.id} value={tk.id}>
                          {tk.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              ) : (
                <div className="sm:col-span-2">
                  <label className="block font-medium text-[#08324A] mb-1">
                    {t.phase5.crmOrdersExtra.unitLabel}
                  </label>
                  <select
                    required
                    value={unitId}
                    onChange={(e) => setUnitId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/20 bg-white"
                  >
                    {internalUnits.length === 0 ? (
                      <>
                        <option value="unit-granja">Granja Ykuá Ryguasu</option>
                        <option value="unit-engorda-curta">Engorda curta de juvenis</option>
                      </>
                    ) : (
                      internalUnits.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name}
                        </option>
                      ))
                    )}
                  </select>
                </div>
              )}
            </div>

            <div>
              <label className="block font-medium text-[#08324A] mb-1">
                {t.phase4.crm.ordersModule.currencyLabel}
              </label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                className="px-3 py-2 rounded-xl border border-[#0E7C86]/20 bg-white"
              >
                <option value="USD">USD</option>
                <option value="PYG">PYG (Gs)</option>
              </select>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#08324A]">Itens</span>
                <button
                  type="button"
                  onClick={() =>
                    setItems((prev) => [
                      ...prev,
                      {
                        produto: 'Tilápia fresca',
                        especie: 'tilapia',
                        quantidade: 50,
                        unidade: 'kg',
                        preco: 2.5,
                      },
                    ])
                  }
                  className="text-[#0E7C86] font-semibold cursor-pointer"
                >
                  + {t.phase4.crm.ordersModule.addItemBtn}
                </button>
              </div>
              {items.map((item, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <input
                    className="col-span-4 px-2 py-1.5 rounded-lg border border-[#0E7C86]/20"
                    placeholder={t.phase4.crm.ordersModule.itemProduct}
                    value={item.produto}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, produto: e.target.value } : x))
                      )
                    }
                  />
                  <input
                    className="col-span-2 px-2 py-1.5 rounded-lg border border-[#0E7C86]/20"
                    placeholder={t.phase4.crm.ordersModule.itemSpecies}
                    value={item.especie}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, especie: e.target.value } : x))
                      )
                    }
                  />
                  <input
                    type="number"
                    min={1}
                    className="col-span-2 px-2 py-1.5 rounded-lg border border-[#0E7C86]/20"
                    value={item.quantidade}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((x, i) =>
                          i === idx ? { ...x, quantidade: Number(e.target.value) } : x
                        )
                      )
                    }
                  />
                  <select
                    className="col-span-1 px-1 py-1.5 rounded-lg border border-[#0E7C86]/20 bg-white"
                    value={item.unidade}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((x, i) =>
                          i === idx ? { ...x, unidade: e.target.value as OrderUnit } : x
                        )
                      )
                    }
                  >
                    <option value="kg">kg</option>
                    <option value="un">un</option>
                    <option value="cx">cx</option>
                    <option value="dz">dz</option>
                    <option value="bandeja">bandeja</option>
                  </select>
                  <input
                    type="number"
                    min={0.01}
                    step="0.01"
                    className="col-span-2 px-2 py-1.5 rounded-lg border border-[#0E7C86]/20"
                    value={item.preco}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((x, i) =>
                          i === idx ? { ...x, preco: Number(e.target.value) } : x
                        )
                      )
                    }
                  />
                  {items.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                      className="col-span-1 text-[#E85D4A] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div>
              <label className="block font-medium text-[#08324A] mb-1">
                {t.phase4.crm.ordersModule.notesLabel}
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/20"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-[#08324A]/20 font-semibold cursor-pointer"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-xl bg-[#08324A] text-white font-semibold cursor-pointer"
              >
                {t.common.save}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
