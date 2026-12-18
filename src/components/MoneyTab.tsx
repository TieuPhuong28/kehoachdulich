import { Link } from "react-router-dom";
import { kindOf } from "./BookingList";
import type { Booking, Expense, Stop, Trip } from "../data/db";
import {
  setExpensePayer,
  saveExpense,
  dayCount,
  dayLabel,
  moneyTotals,
  payAsPlanned,
  todayISO,
  useBookings,
  useExpenses,
  type MoneyTotals,
} from "../data/repo";
import { CATEGORIES, categoryOf, formatVND, perPersonText, shortVND } from "../lib/money";

/**
 * Thẻ tổng. Không có ngân sách: kế hoạch, đã chi, còn lại / vượt.
 * Có ngân sách: ngân sách, đã chi, còn lại so với ngân sách; thêm dòng kế hoạch đã xếp được bao nhiêu.
 * Đi từ 2 người: thêm tiền mỗi người.
 */
export function MoneySummary({ totals, budget, people }: { totals: MoneyTotals; budget?: number; people?: number }) {
  const { planned, actual } = totals;
  const target = budget || planned;
  const left = target - actual;
  const pct = target ? Math.min(100, (actual / target) * 100) : actual ? 100 : 0;
  const over = target > 0 && actual > target;
  const each = perPersonText(actual || planned || budget || 0, people);
  return (
    <div className="money-card">
      <div className="money-cols">
        <div>
          <span>{budget ? "Ngân sách" : "Kế hoạch"}</span>
          <b>{formatVND(target)}</b>
        </div>
        <div>
          <span>Đã chi</span>
          <b>{formatVND(actual)}</b>
        </div>
        {target > 0 && (
          <div className={over ? "over" : "left"}>
            <span>{over ? "Vượt" : "Còn lại"}</span>
            <b>{formatVND(Math.abs(left))}</b>
          </div>
        )}
      </div>
      <div
        className={`bar${over ? " over" : ""}`}
        role="progressbar"
        aria-valuenow={actual}
        aria-valuemax={target}
      >
        <i style={{ width: `${pct}%` }} />
      </div>
      {budget ? (
        <p className="small">
          {planned > budget
            ? `Kế hoạch ${shortVND(planned)} vượt ngân sách ${shortVND(planned - budget)}`
            : `Đã xếp kế hoạch ${shortVND(planned)} · chưa xếp ${shortVND(budget - planned)}`}
        </p>
      ) : null}
      {(totals.unpaidCount > 0 || totals.extraCount > 0) && (
        <p className="small">
          {[
            totals.unpaidCount > 0 &&
              `${totals.unpaidCount} khoản dự kiến chưa chi (${shortVND(totals.unpaid)})`,
            totals.extraCount > 0 &&
              `${totals.extraCount} khoản phát sinh (${shortVND(totals.extra)})`,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      )}
      {each && (
        <p className="small">
          👥 {people} người · {each}
          {actual ? " (theo tiền đã chi)" : planned ? " (theo dự kiến)" : " (theo ngân sách)"}
        </p>
      )}
    </div>
  );
}

/** Theo nhóm: thanh đã chi so với kế hoạch */
export function CategoryBars({ totals }: { totals: MoneyTotals }) {
  const rows = CATEGORIES.filter(
    (c) => totals.byCategory[c.id].planned || totals.byCategory[c.id].actual,
  );
  if (!rows.length) return null;
  const max = Math.max(
    ...rows.map((c) =>
      Math.max(totals.byCategory[c.id].planned, totals.byCategory[c.id].actual),
    ),
  );
  return (
    <div className="card cat-bars">
      {rows.map((c) => {
        const { planned, actual } = totals.byCategory[c.id];
        return (
          <div key={c.id} className="cat-row">
            <span className="cat-name">
              {c.icon} {c.label}
            </span>
            <span className="cat-num">
              <b className={planned && actual > planned ? "over" : ""}>
                {shortVND(actual)}
              </b>
              {planned > 0 && (
                <span className="muted"> / {shortVND(planned)}</span>
              )}
            </span>
            <span className="cat-track">
              {planned > 0 && (
                <i
                  className="plan"
                  style={{ width: `${(planned / max) * 100}%` }}
                />
              )}
              <i
                className="act"
                style={{
                  width: `${(actual / max) * 100}%`,
                  background: c.color,
                }}
              />
            </span>
          </div>
        );
      })}
      <p className="muted small legend-money">
        <i className="act-dot" /> đã chi <i className="plan-dot" /> kế hoạch
      </p>
    </div>
  );
}

export default function MoneyTab({
  trip,
  stops,
}: {
  trip: Trip;
  stops: Stop[];
}) {
  const expenses = useExpenses(trip.id);
  const bookings = useBookings(trip.id);
  if (expenses === undefined || bookings === undefined) return null;

  const days = dayCount(trip.startDate, trip.endDate);
  const t = todayISO();
  const during = t >= trip.startDate && t <= trip.endDate;
  const totals = moneyTotals(expenses);
  const groups: { key: string; title: string; list: Expense[] }[] = [
    {
      key: "all",
      title: "Chung cả chuyến",
      list: expenses.filter((e) => e.day === undefined),
    },
    ...Array.from({ length: days }, (_, d) => ({
      key: String(d),
      title: `Ngày ${d + 1} · ${dayLabel(trip.startDate, d)}`,
      list: expenses.filter((e) => e.day === d),
    })),
  ].filter((g) => g.list.length);
  const todayDay = during ? dayCount(trip.startDate, t) - 1 : undefined;
  const base = `/trip/${trip.id}/expense/new`;
  const spendUrl = `${base}?mode=spend${todayDay !== undefined ? `&day=${todayDay}` : ""}`;

  return (
    <div className="tab-body">
      {expenses.length === 0 && trip.budget ? (
        <MoneySummary totals={totals} budget={trip.budget} people={trip.people} />
      ) : null}
      {expenses.length === 0 ? (
        <>
          <div className="empty">
            <p>Chưa có khoản tiền nào.</p>
            <p className="muted">
              {during
                ? 'Bấm "Vừa chi" mỗi khi trả tiền, app tự so với kế hoạch.'
                : 'Trước chuyến đi: ghi các khoản dự kiến (xe, chỗ ở, ăn uống…). Khi đi, bấm "Đã chi" để ghi tiền thật, app tự so với kế hoạch.'}
            </p>
          </div>
          {!during && <QuickFill trip={trip} bookings={bookings} days={days} />}
        </>
      ) : (
        <>
          <MoneySummary totals={totals} budget={trip.budget} people={trip.people} />
          <CategoryBars totals={totals} />
          {(trip.members?.length ?? 0) >= 2 && <SplitMoney members={trip.members!} expenses={expenses} />}
          {groups.map((g) => (
            <section key={g.key}>
              <h2 className="sec">
                <span>{g.title}</span>
                <GroupTotal list={g.list} />
              </h2>
              <ul className="card expenses">
                {g.list.map((e) => (
                  <ExpenseRow
                    key={e.id}
                    trip={trip}
                    expense={e}
                    all={expenses}
                    stops={stops}
                    bookings={bookings}
                  />
                ))}
              </ul>
            </section>
          ))}
        </>
      )}

      <div className="actions">
        {during ? (
          <>
            <Link to={spendUrl} className="btn primary grow">
              + Vừa chi
            </Link>
            <Link to={`${base}?mode=plan`} className="btn">
              + Dự kiến
            </Link>
          </>
        ) : (
          <>
            <Link to={`${base}?mode=plan`} className="btn primary grow">
              + Khoản dự kiến
            </Link>
            <Link to={spendUrl} className="btn">
              + Đã chi
            </Link>
          </>
        )}
      </div>
      <p className="muted small">
        Tiền vé, phòng của mục Đặt chỗ thì nhập ngay trong đặt chỗ đó, sẽ tự
        hiện ở đây.
      </p>
    </div>
  );
}

function ExpenseRow({
  trip,
  expense: e,
  all,
  stops,
  bookings,
}: {
  trip: Trip;
  expense: Expense;
  all: Expense[];
  stops: Stop[];
  bookings: Booking[];
}) {
  const c = categoryOf(e.category);
  const stop = stops.find((s) => s.id === e.stopId);
  const booking = bookings.find((b) => b.id === e.bookingId);
  const href = booking
    ? `/trip/${trip.id}/booking/${booking.id}`
    : `/trip/${trip.id}/expense/${e.id}`;
  const over =
    e.planned !== undefined && e.actual !== undefined && e.actual > e.planned;
  const under =
    e.planned !== undefined && e.actual !== undefined && e.actual < e.planned;
  // Khoản dự kiến kiểu "ngân sách nhóm" (vd. Ăn uống 3 ngày) mà đã có các khoản lẻ cùng nhóm:
  // hiện số đã tiêu trong nhóm, không hiện nút "Đã trả" để khỏi tính hai lần
  const spentInGroup =
    e.actual === undefined && e.planned !== undefined
      ? all
          .filter((x) => x.category === e.category && x.planned === undefined)
          .reduce((s, x) => s + (x.actual ?? 0), 0)
      : 0;
  const sub = [
    booking && "🎫 Đặt chỗ",
    stop && `📍 ${stop.name}`,
    e.paidBy && `👤 ${e.paidBy} trả`,
    spentInGroup > 0 &&
      `đã tiêu ${shortVND(spentInGroup)} trong nhóm ${c.label.toLowerCase()}`,
    e.notes,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <li>
      <span
        className="eicon"
        style={{ background: `${c.color}1a` }}
        aria-label={c.label}
      >
        {c.icon}
      </span>
      <Link to={href} className="etext">
        <b>{e.title}</b>
        {sub && <span className="meta">{sub}</span>}
      </Link>
      <span className="eamount">
        {e.actual !== undefined ? (
          <Link to={href} className="eamount-link" aria-label={`Sửa ${e.title}`}>
            <b className={over ? "over" : under ? "under" : ""}>
              {shortVND(e.actual)}
            </b>
            <span className="muted">
              {e.planned !== undefined
                ? `KH ${shortVND(e.planned)}`
                : "phát sinh"}
            </span>
          </Link>
        ) : (
          <>
            <Link to={href} className="planned" aria-label={`Sửa ${e.title}`}>
              {shortVND(e.planned ?? 0)}
            </Link>
            {spentInGroup === 0 && (
              <button
                className="pay"
                onClick={() => payAsPlanned(e.id)}
                aria-label={`Đã trả ${e.title} đúng ${formatVND(e.planned ?? 0)}`}
              >
                ✓ Đã trả
              </button>
            )}
          </>
        )}
      </span>
    </li>
  );
}

function GroupTotal({ list }: { list: Expense[] }) {
  const t = moneyTotals(list);
  return (
    <span className="small">
      {t.actual ? `đã chi ${shortVND(t.actual)}` : `KH ${shortVND(t.planned)}`}
    </span>
  );
}

/** Ước tính tiền ăn mỗi người mỗi ngày (đồng). Chỉ để gợi ý, người dùng sửa sau. */
const FOOD_PER_PERSON_DAY = 150_000;
const TRANSPORT_KINDS = new Set(["flight", "train", "bus"]);

/**
 * Điền nhanh khi chưa có khoản nào: lấy từ Đặt chỗ, ước tính tiền ăn theo số người × số ngày,
 * và lối tắt ghi chỗ ở / di chuyển nếu Đặt chỗ chưa có.
 */
function QuickFill({ trip, bookings, days }: { trip: Trip; bookings: Booking[]; days: number }) {
  const people = trip.people ?? 1;
  const food = FOOD_PER_PERSON_DAY * people * days;
  const base = `/trip/${trip.id}/expense/new?mode=plan`;
  const hasHotel = bookings.some((b) => b.kind === "hotel");
  const hasTransport = bookings.some((b) => TRANSPORT_KINDS.has(b.kind));

  return (
    <section className="quick-fill">
      <h2 className="sec">
        <span>Điền nhanh</span>
      </h2>
      <ul className="card qf-list">
        {bookings.map((b) => (
          <li key={b.id}>
            <Link to={`/trip/${trip.id}/booking/${b.id}`}>
              <span className="qf-icon">{kindOf(b.kind).icon}</span>
              <span className="grow">
                <b>{b.title}</b>
                <span className="meta">Từ Đặt chỗ · nhập giá vé / phòng</span>
              </span>
              <span className="qf-go">Nhập giá ›</span>
            </Link>
          </li>
        ))}
        <li>
          <button
            onClick={() =>
              saveExpense(trip.id, {
                category: "food",
                title: "Ăn uống (ước tính)",
                planned: food,
                notes: `${shortVND(FOOD_PER_PERSON_DAY)}/người/ngày × ${people} người × ${days} ngày`,
              })
            }
          >
            <span className="qf-icon">🍜</span>
            <span className="grow">
              <b>Ăn uống ≈ {shortVND(food)}</b>
              <span className="meta">
                {shortVND(FOOD_PER_PERSON_DAY)}/người/ngày × {people} người × {days} ngày · sửa được sau
              </span>
            </span>
            <span className="qf-go">+ Thêm</span>
          </button>
        </li>
        {!hasHotel && days > 1 && (
          <li>
            <Link to={`${base}&cat=lodging`}>
              <span className="qf-icon">🏨</span>
              <span className="grow">
                <b>Chỗ ở</b>
                <span className="meta">{days - 1} đêm · chưa có trong Đặt chỗ</span>
              </span>
              <span className="qf-go">+ Thêm</span>
            </Link>
          </li>
        )}
        {!hasTransport && (
          <li>
            <Link to={`${base}&cat=transport`}>
              <span className="qf-icon">🚗</span>
              <span className="grow">
                <b>Di chuyển</b>
                <span className="meta">Xăng, vé xe, taxi</span>
              </span>
              <span className="qf-go">+ Thêm</span>
            </Link>
          </li>
        )}
      </ul>
    </section>
  );
}

/**
 * Chia đều tiền đã chi cho mọi người. Ai trả nhiều hơn phần mình thì được nhận lại.
 * Trả nợ theo cách ít lần chuyển nhất (người nợ nhiều nhất trả người được nhận nhiều nhất).
 */
export function settle(members: string[], expenses: Expense[]) {
  const spent = expenses.filter((e) => (e.actual ?? 0) > 0);
  const paid = new Map(members.map((m) => [m, 0]));
  for (const e of spent) if (e.paidBy && paid.has(e.paidBy)) paid.set(e.paidBy, paid.get(e.paidBy)! + e.actual!);
  const total = spent.reduce((s, e) => s + e.actual!, 0);
  const share = total / members.length;
  const unassigned = spent.filter((e) => !e.paidBy || !paid.has(e.paidBy));
  const bal = members.map((m) => ({ m, v: paid.get(m)! - share }));
  const transfers: { from: string; to: string; amount: number }[] = [];
  const debt = bal.filter((b) => b.v < -500).map((b) => ({ ...b, v: -b.v }));
  const credit = bal.filter((b) => b.v > 500).map((b) => ({ ...b }));
  debt.sort((a, b) => b.v - a.v);
  credit.sort((a, b) => b.v - a.v);
  let i = 0;
  let j = 0;
  while (i < debt.length && j < credit.length) {
    const amount = Math.min(debt[i].v, credit[j].v);
    if (amount >= 1000) transfers.push({ from: debt[i].m, to: credit[j].m, amount: Math.round(amount / 1000) * 1000 });
    debt[i].v -= amount;
    credit[j].v -= amount;
    if (debt[i].v < 500) i++;
    if (credit[j].v < 500) j++;
  }
  return { total, share, paid, unassigned, transfers };
}

function SplitMoney({ members, expenses }: { members: string[]; expenses: Expense[] }) {
  const { total, share, paid, unassigned, transfers } = settle(members, expenses);
  if (!total) return null;
  return (
    <section className="split">
      <h2 className="sec">
        <span>👥 Chia tiền</span>
        <span className="muted">mỗi người {shortVND(share)}</span>
      </h2>
      <div className="card split-card">
        <ul className="split-paid">
          {members.map((m) => (
            <li key={m}>
              <span className="grow">{m}</span>
              <span className="muted small">đã trả</span>
              <b>{shortVND(paid.get(m)!)}</b>
            </li>
          ))}
        </ul>
        {unassigned.length > 0 ? (
          <div className="split-unassigned">
            <p className="small">
              <b>{unassigned.length} khoản chưa ghi ai trả</b> ({shortVND(unassigned.reduce((s, e) => s + e.actual!, 0))}). Chọn người trả để tính đúng:
            </p>
            <ul>
              {unassigned.map((e) => (
                <li key={e.id}>
                  <span className="grow">
                    {e.title} <span className="muted">· {shortVND(e.actual!)}</span>
                  </span>
                  <select
                    className="small-select"
                    value=""
                    aria-label={`Ai trả ${e.title}`}
                    onChange={(ev) => setExpensePayer(e.id, ev.target.value || undefined)}
                  >
                    <option value="">Ai trả?</option>
                    {members.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </li>
              ))}
            </ul>
          </div>
        ) : transfers.length === 0 ? (
          <p className="split-ok">✓ Mọi người đã trả đều nhau, không ai nợ ai.</p>
        ) : (
          <ul className="split-transfers">
            {transfers.map((t, k) => (
              <li key={k}>
                <b>{t.from}</b> <span className="muted">trả</span> <b>{t.to}</b>
                <span className="amt">{formatVND(t.amount)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
