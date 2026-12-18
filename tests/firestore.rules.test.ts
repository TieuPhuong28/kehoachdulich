// Kiểm tra quy tắc firestore.rules trên Firebase Emulator: npm run test:rules
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { Timestamp, collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore';

let env: RulesTestEnvironment;

// an: chủ chuyến · binh: được sửa · chi: chỉ xem · dung: người ngoài
const as = (uid: string) => env.authenticatedContext(uid).firestore();
const guest = () => env.unauthenticatedContext().firestore();

const trip = {
  name: 'Mộc Châu',
  ownerId: 'an',
  memberIds: ['an', 'binh', 'chi'],
  roles: { an: 'owner', binh: 'editor', chi: 'viewer' },
};

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-du-lich',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
});

afterAll(() => env.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'trips/t1'), trip);
    await setDoc(doc(db, 'trips/t1/stops/s1'), { tripId: 't1', name: 'Đồi chè' });
    await setDoc(doc(db, 'invites/MOI-12345'), {
      tripId: 't1', role: 'viewer', createdBy: 'an', expiresAt: Timestamp.fromMillis(Date.now() + 86400000),
    });
    await setDoc(doc(db, 'invites/HET-HAN-01'), {
      tripId: 't1', role: 'editor', createdBy: 'an', expiresAt: Timestamp.fromMillis(Date.now() - 1000),
    });
  });
});

describe('chuyến đi', () => {
  it('thành viên đọc được, người ngoài và khách thì không', async () => {
    for (const u of ['an', 'binh', 'chi']) await assertSucceeds(getDoc(doc(as(u), 'trips/t1')));
    await assertFails(getDoc(doc(as('dung'), 'trips/t1')));
    await assertFails(getDoc(doc(guest(), 'trips/t1')));
  });

  it('truy vấn danh sách chuyến phải lọc theo chính mình', async () => {
    await assertSucceeds(getDocs(query(collection(as('dung'), 'trips'), where('memberIds', 'array-contains', 'dung'))));
    await assertFails(getDocs(collection(as('dung'), 'trips')));
    await assertFails(getDocs(query(collection(as('dung'), 'trips'), where('memberIds', 'array-contains', 'an'))));
  });

  it('tạo chuyến: chỉ được làm chủ chuyến của chính mình', async () => {
    const mine = { name: 'Đà Lạt', ownerId: 'dung', memberIds: ['dung'], roles: { dung: 'owner' } };
    await assertSucceeds(setDoc(doc(as('dung'), 'trips/t2'), mine));
    await assertFails(setDoc(doc(as('dung'), 'trips/t3'), { ...mine, ownerId: 'an', memberIds: ['an'], roles: { an: 'owner' } }));
    await assertFails(setDoc(doc(as('dung'), 'trips/t4'), { ...mine, memberIds: ['dung', 'an'], roles: { dung: 'owner', an: 'editor' } }));
    await assertFails(setDoc(doc(guest(), 'trips/t5'), mine));
  });

  it('chủ và người được sửa thì sửa được nội dung; người xem thì không', async () => {
    await assertSucceeds(updateDoc(doc(as('an'), 'trips/t1'), { name: 'Mộc Châu 2' }));
    await assertSucceeds(updateDoc(doc(as('binh'), 'trips/t1'), { name: 'Mộc Châu 3' }));
    await assertFails(updateDoc(doc(as('chi'), 'trips/t1'), { name: 'x' }));
    await assertFails(updateDoc(doc(as('dung'), 'trips/t1'), { name: 'x' }));
  });

  it('người được sửa không tự nâng quyền hay thêm người', async () => {
    await assertFails(updateDoc(doc(as('binh'), 'trips/t1'), { 'roles.binh': 'owner' }));
    await assertFails(updateDoc(doc(as('binh'), 'trips/t1'), { 'roles.chi': 'editor' }));
    await assertFails(updateDoc(doc(as('binh'), 'trips/t1'), { memberIds: [...trip.memberIds, 'dung'], 'roles.dung': 'editor' }));
  });

  it('chủ chuyến đổi quyền và bỏ người được, nhưng không tạo thêm chủ', async () => {
    await assertSucceeds(updateDoc(doc(as('an'), 'trips/t1'), { 'roles.chi': 'editor' }));
    await assertSucceeds(updateDoc(doc(as('an'), 'trips/t1'), { memberIds: ['an', 'binh'], roles: { an: 'owner', binh: 'editor' } }));
    await assertFails(updateDoc(doc(as('an'), 'trips/t1'), { 'roles.binh': 'owner' }));
    await assertFails(updateDoc(doc(as('an'), 'trips/t1'), { 'roles.binh': 'admin' }));
    await assertFails(updateDoc(doc(as('an'), 'trips/t1'), { memberIds: ['binh'], roles: { binh: 'editor' } }));
    await assertFails(updateDoc(doc(as('an'), 'trips/t1'), { memberIds: ['an', 'binh', 'chi', 'dung'] }));
  });

  it('thành viên tự rời chuyến được, không bỏ được người khác', async () => {
    await assertSucceeds(updateDoc(doc(as('chi'), 'trips/t1'), { memberIds: ['an', 'binh'], roles: { an: 'owner', binh: 'editor' } }));
    await assertFails(updateDoc(doc(as('binh'), 'trips/t1'), { memberIds: ['binh'], roles: { binh: 'editor' } }));
  });

  it('chỉ chủ chuyến xoá được chuyến', async () => {
    await assertFails(deleteDoc(doc(as('binh'), 'trips/t1')));
    await assertSucceeds(deleteDoc(doc(as('an'), 'trips/t1')));
  });
});

describe('mục con của chuyến (điểm, đặt chỗ, chi phí…)', () => {
  it('thành viên đọc được, người ngoài thì không', async () => {
    await assertSucceeds(getDoc(doc(as('chi'), 'trips/t1/stops/s1')));
    await assertSucceeds(getDocs(collection(as('chi'), 'trips/t1/stops')));
    await assertFails(getDoc(doc(as('dung'), 'trips/t1/stops/s1')));
    await assertFails(getDocs(collection(as('dung'), 'trips/t1/stops')));
  });

  it('chủ và người được sửa thì ghi được, người xem thì không', async () => {
    await assertSucceeds(setDoc(doc(as('binh'), 'trips/t1/expenses/e1'), { tripId: 't1', title: 'Xe' }));
    await assertSucceeds(deleteDoc(doc(as('an'), 'trips/t1/stops/s1')));
    await assertFails(setDoc(doc(as('chi'), 'trips/t1/expenses/e2'), { tripId: 't1', title: 'Xe' }));
    await assertFails(setDoc(doc(as('dung'), 'trips/t1/expenses/e3'), { tripId: 't1', title: 'Xe' }));
  });

  it('tạo chuyến kèm mục con trong cùng một lô (nhập file)', async () => {
    const db = as('dung');
    const b = writeBatch(db);
    b.set(doc(db, 'trips/t9'), { name: 'Nhập', ownerId: 'dung', memberIds: ['dung'], roles: { dung: 'owner' } });
    b.set(doc(db, 'trips/t9/stops/a'), { tripId: 't9', name: 'A' });
    await assertSucceeds(b.commit());
    // Không dùng lô để chen mục con vào chuyến của người khác
    const b2 = writeBatch(db);
    b2.set(doc(db, 'trips/t1/stops/x'), { tripId: 't1', name: 'X' });
    await assertFails(b2.commit());
  });

  it('xoá chuyến kèm mọi mục con trong cùng một lô; người được sửa thì không', async () => {
    const del = (u: string) => {
      const db = as(u);
      const b = writeBatch(db);
      b.delete(doc(db, 'trips/t1/stops/s1'));
      b.delete(doc(db, 'trips/t1'));
      return b.commit();
    };
    await assertFails(del('binh'));
    await assertSucceeds(del('an'));
  });

  it('tripId phải khớp chuyến; tên mục con lạ bị từ chối', async () => {
    await assertFails(setDoc(doc(as('an'), 'trips/t1/stops/s2'), { tripId: 'khac', name: 'x' }));
    await assertFails(setDoc(doc(as('an'), 'trips/t1/linhtinh/x'), { tripId: 't1' }));
  });
});

describe('mã mời', () => {
  it('biết mã thì đọc được, không liệt kê được', async () => {
    await assertSucceeds(getDoc(doc(as('dung'), 'invites/MOI-12345')));
    await assertFails(getDocs(collection(as('dung'), 'invites')));
    await assertFails(getDoc(doc(guest(), 'invites/MOI-12345')));
  });

  it('chỉ chủ chuyến tạo mã, quyền là sửa hoặc xem', async () => {
    const inv = { tripId: 't1', role: 'editor', createdBy: 'an', expiresAt: Timestamp.fromMillis(Date.now() + 3600000) };
    await assertSucceeds(setDoc(doc(as('an'), 'invites/MOI-ABCDEF'), inv));
    await assertFails(setDoc(doc(as('an'), 'invites/MOI-OWNER1'), { ...inv, role: 'owner' }));
    await assertFails(setDoc(doc(as('an'), 'invites/NGAN'), inv));
    await assertFails(setDoc(doc(as('binh'), 'invites/MOI-BINH01'), { ...inv, createdBy: 'binh' }));
  });

  it('vào chuyến bằng mã: đúng quyền của mã, mã hết hạn thì không', async () => {
    const join = { memberIds: [...trip.memberIds, 'dung'], 'roles.dung': 'viewer', joinedWith: 'MOI-12345' };
    await assertFails(updateDoc(doc(as('dung'), 'trips/t1'), { ...join, 'roles.dung': 'editor' }));
    await assertFails(updateDoc(doc(as('dung'), 'trips/t1'), { ...join, joinedWith: 'HET-HAN-01', 'roles.dung': 'editor' }));
    await assertFails(updateDoc(doc(as('dung'), 'trips/t1'), { ...join, joinedWith: 'KHONG-CO-MA' }));
    await assertFails(updateDoc(doc(as('dung'), 'trips/t1'), { ...join, name: 'đổi tên' }));
    await assertSucceeds(updateDoc(doc(as('dung'), 'trips/t1'), join));
    await assertSucceeds(getDoc(doc(as('dung'), 'trips/t1/stops/s1')));
  });
});

describe('users', () => {
  it('chỉ đọc và ghi hồ sơ của chính mình', async () => {
    await assertSucceeds(setDoc(doc(as('an'), 'users/an'), { email: 'an@example.com' }));
    await assertFails(getDoc(doc(as('binh'), 'users/an')));
  });
});
