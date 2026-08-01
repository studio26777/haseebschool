// ============================================================
// data.js — Firestore data-access helpers shared by all modules
// Collections: students, classes, feePayments, results
// ============================================================

function formatCurrency(n){
  const num = Number(n || 0);
  return 'Rs ' + num.toLocaleString('en-PK');
}

function currentPeriod(){
  const d = new Date();
  return d.toLocaleString('en-US', { month: 'long', year: 'numeric' }); // e.g. "July 2026"
}

function currentAcademicYear(){
  // Pakistani school sessions usually run roughly April–March.
  // From March onward we're in the "this year–next year" session,
  // otherwise we're still in the tail of last year's session.
  const d = new Date();
  const y = d.getFullYear();
  return (d.getMonth() >= 2) ? `${y}-${y + 1}` : `${y - 1}-${y}`;
}

function nextAcademicYear(year){
  const m = /^(\d{4})-(\d{4})$/.exec((year || '').trim());
  if (!m) return currentAcademicYear();
  const start = Number(m[1]) + 1;
  return `${start}-${start + 1}`;
}

function suggestStudentNo(){
  return 'STU' + Date.now().toString().slice(-6);
}

function friendlyDbError(err){
  const msg = (err && err.message) || '';
  const code = (err && err.code) || '';
  if (code === 'permission-denied' || /permission/i.test(msg) || /insufficient/i.test(msg)){
    return 'Database permission denied. In Firebase Console → Firestore Database → Rules, confirm they say "allow read, write: if true;" (see README) — this is almost always why saving fails.';
  }
  if (/network|offline|unavailable/i.test(msg)){
    return 'Could not reach the database. Check your internet connection and try again.';
  }
  return msg || 'Unknown error — check the browser console for details.';
}

/* -------------------- STUDENTS -------------------- */
async function addStudent(data){
  const ref = await addDoc(collection(db, 'students'), {
    ...data,
    admissionFeePaidAmount: Number(data.admissionFeePaidAmount || 0),
    monthlyFee: Number(data.monthlyFee || 0),
    annualFee: Number(data.annualFee || 0),
    createdAt: serverTimestamp()
  });
  return ref.id;
}

async function updateStudent(id, data){
  await updateDoc(doc(db, 'students', id), data);
}

async function getStudent(id){
  const snap = await getDoc(doc(db, 'students', id));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

async function getAllStudents(){
  const snap = await getDocs(query(collection(db, 'students'), orderBy('createdAt', 'desc')));
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

async function searchStudents(term){
  const all = await getAllStudents();
  if (!term) return all;
  const t = term.trim().toLowerCase();
  return all.filter(s =>
    (s.studentNo || '').toLowerCase().includes(t) ||
    (s.name || '').toLowerCase().includes(t) ||
    (s.className || '').toLowerCase().includes(t) ||
    (s.father || '').toLowerCase().includes(t)
  );
}

/* -------------------- CLASSES -------------------- */
async function addClass(data){
  const ref = await addDoc(collection(db, 'classes'), {
    ...data,
    monthlyFee: Number(data.monthlyFee || 0),
    annualFee: Number(data.annualFee || 0),
    createdAt: serverTimestamp()
  });
  return ref.id;
}

async function getAllClasses(){
  const snap = await getDocs(query(collection(db, 'classes'), orderBy('createdAt', 'desc')));
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

async function studentsInClass(classId){
  const snap = await getDocs(query(collection(db, 'students'), where('classId', '==', classId)));
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

function distinctAcademicYears(classes){
  const years = new Set();
  classes.forEach(c => { if (c.academicYear) years.add(c.academicYear); });
  return Array.from(years).sort().reverse();
}

/**
 * Fees increase every year — this duplicates every class from
 * sourceYear into targetYear, bumping monthly/annual fees by a
 * percentage (or a flat rupee amount), so the old year's classes
 * (and any students already tagged to them) stay untouched for
 * history/records.
 */
async function rolloverClassesForNewYear({ sourceYear, targetYear, increasePercent = 0, increaseFlatMonthly = 0, increaseFlatAnnual = 0 }){
  const all = await getAllClasses();
  const sourceClasses = all.filter(c => (c.academicYear || '') === sourceYear);
  const alreadyInTarget = new Set(
    all.filter(c => (c.academicYear || '') === targetYear).map(c => `${c.className}||${c.section || ''}`)
  );

  let created = 0, skipped = 0;
  for (const c of sourceClasses){
    const key = `${c.className}||${c.section || ''}`;
    if (alreadyInTarget.has(key)){ skipped++; continue; }
    const factor = 1 + (Number(increasePercent || 0) / 100);
    const newMonthly = Math.round(Number(c.monthlyFee || 0) * factor + Number(increaseFlatMonthly || 0));
    const newAnnual = Math.round(Number(c.annualFee || 0) * factor + Number(increaseFlatAnnual || 0));
    await addClass({
      className: c.className,
      section: c.section || '',
      academicYear: targetYear,
      monthlyFee: newMonthly,
      annualFee: newAnnual
    });
    created++;
  }
  return { created, skipped, total: sourceClasses.length };
}

/* -------------------- FEE PAYMENTS -------------------- */
/**
 * Saves a fee payment. Before saving a "monthly" or "annual" fee,
 * this checks whether a payment of that same type + period already
 * exists for this student, and blocks it if so — this is what stops
 * the same month (e.g. "July 2026") from being recorded more than
 * once for the same student, which was inflating the payment history
 * / total received on the Fee Slip page.
 */
async function addFeePayment(payment){
  if (payment.type === 'monthly' || payment.type === 'annual'){
    const existing = await paymentsForStudent(payment.studentId);
    const alreadyPaid = existing.some(p => p.type === payment.type && p.period === payment.period);
    if (alreadyPaid){
      const label = payment.type === 'monthly' ? 'Monthly' : 'Annual';
      throw new Error(`${label} fee for ${payment.period} has already been recorded for this student.`);
    }
  }

  const ref = await addDoc(collection(db, 'feePayments'), {
    ...payment,
    amount: Number(payment.amount || 0),
    concession: Number(payment.concession || 0),
    admissionFeeCollected: Number(payment.admissionFeeCollected || 0),
    examFee: Number(payment.examFee || 0),
    otherCharges: Number(payment.otherCharges || 0),
    createdAt: serverTimestamp()
  });
  return ref.id;
}

/**
 * Deletes a single fee payment record — used to undo a payment that
 * was accidentally recorded against the wrong student (e.g. paid
 * Ali's fee but it got saved under Aliza's name). After deleting the
 * wrong entry here, go to Pay Fee and record it again for the
 * correct student.
 */
async function deleteFeePayment(id){
  await deleteDoc(doc(db, 'feePayments', id));
}

/**
 * Moves a fee payment from one student to another without losing the
 * record — a one-click fix for the "paid the wrong student" mistake,
 * instead of deleting and re-entering it manually.
 */
async function reassignFeePayment(paymentId, newStudent){
  await updateDoc(doc(db, 'feePayments', paymentId), {
    studentId: newStudent.id,
    studentNo: newStudent.studentNo || '',
    studentName: newStudent.name || '',
    className: newStudent.className || '',
    correctedAt: serverTimestamp()
  });
}

/**
 * Generates the next sequential receipt number, e.g. "R-2026-0001".
 * Uses a simple counter document — fine for a single-admin site.
 */
async function nextReceiptNumber(){
  const year = new Date().getFullYear();
  const ref = doc(db, 'system', 'receiptCounter');
  let next = 1;
  try {
    const snap = await getDoc(ref);
    if (snap.exists()){
      const data = snap.data();
      next = (data.year === year) ? Number(data.last || 0) + 1 : 1;
    }
    await setDoc(ref, { year, last: next }, { merge: true });
  } catch(e){
    console.error('Receipt counter unavailable, falling back to a time-based number.', e);
    next = Number(String(Date.now()).slice(-4));
  }
  return `R-${year}-${String(next).padStart(4, '0')}`;
}

/**
 * Converts a rupee amount into words for the fee slip, e.g.
 * 3000 -> "Three Thousand Only".
 */
function numberToWords(num){
  num = Math.round(Number(num || 0));
  if (num === 0) return 'Zero Only';
  const ones = ['','One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten',
    'Eleven','Twelve','Thirteen','Fourteen','Fifteen','Sixteen','Seventeen','Eighteen','Nineteen'];
  const tens = ['','','Twenty','Thirty','Forty','Fifty','Sixty','Seventy','Eighty','Ninety'];

  function twoDigits(n){
    if (n < 20) return ones[n];
    return tens[Math.floor(n/10)] + (n % 10 ? ' ' + ones[n % 10] : '');
  }
  function threeDigits(n){
    if (n < 100) return twoDigits(n);
    return ones[Math.floor(n/100)] + ' Hundred' + (n % 100 ? ' ' + twoDigits(n % 100) : '');
  }

  const crore = Math.floor(num / 10000000); num %= 10000000;
  const lakh = Math.floor(num / 100000); num %= 100000;
  const thousand = Math.floor(num / 1000); num %= 1000;
  const rest = num;

  let parts = [];
  if (crore) parts.push(threeDigits(crore) + ' Crore');
  if (lakh) parts.push(threeDigits(lakh) + ' Lakh');
  if (thousand) parts.push(threeDigits(thousand) + ' Thousand');
  if (rest) parts.push(threeDigits(rest));

  return parts.join(' ') + ' Only';
}

async function paymentsForStudent(studentId){
  const snap = await getDocs(query(collection(db, 'feePayments'), where('studentId', '==', studentId)));
  return snap.docs.map(d => ({ id: d.id, ...d.data() }))
    .sort((a,b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
}

async function allFeePayments(){
  const snap = await getDocs(collection(db, 'feePayments'));
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

/**
 * Fee status for a single student: whether the current month's fee
 * and the one-time admission fee have been paid, per the flowchart's
 * "Display Fee Status: Paid / Pending / Remaining" step.
 */
async function feeStatusForStudent(student){
  const payments = await paymentsForStudent(student.id);
  const period = currentPeriod();
  const monthlyPaidThisPeriod = payments.some(p => p.type === 'monthly' && p.period === period);
  const admissionPaid = !!student.admissionFeePaidAmount && student.admissionFeePaidAmount > 0;
  const totalReceived = payments.reduce((sum, p) => sum + (p.amount || 0), 0);
  const pendingAdmission = admissionPaid ? 0 : Number(student.admissionFee || 0);
  const pendingMonthly = monthlyPaidThisPeriod ? 0 : Number(student.monthlyFee || 0);
  const pendingAmount = pendingAdmission + pendingMonthly;
  return {
    totalReceived,
    pendingAmount,
    monthlyPaidThisPeriod,
    admissionPaid,
    isDefaulter: pendingAmount > 0,
    payments
  };
}

/**
 * Builds the full defaulter list: every student with a pending
 * balance for the current period.
 */
async function getDefaulterList(){
  const students = await getAllStudents();
  const results = [];
  for (const s of students){
    const status = await feeStatusForStudent(s);
    if (status.isDefaulter){
      results.push({ ...s, pendingAmount: status.pendingAmount });
    }
  }
  return results;
}

/* -------------------- RESULTS -------------------- */
async function addResult(result){
  const ref = await addDoc(collection(db, 'results'), {
    ...result,
    createdAt: serverTimestamp()
  });
  return ref.id;
}

/* -------------------- PUBLIC PORTAL (index.html) -------------------- */
/**
 * Used by the public "Check Result" form on index.html. On purpose
 * this requires BOTH the Student No AND the B-Form/CNIC No. to match
 * before returning anything — knowing just a student number (which
 * is often sequential/guessable) is not enough to see someone else's
 * result or personal info.
 */
async function publicVerifyStudent(studentNo, bForm){
  const term = (studentNo || '').trim();
  if (!term) return null;
  const snap = await getDocs(query(collection(db, 'students'), where('studentNo', '==', term)));
  const rows = snap.docs.map(d => ({ id: d.id, ...d.data() }));
  const norm = v => (v || '').toString().trim().toLowerCase();
  return rows.find(r => norm(r.bForm) === norm(bForm)) || null;
}

async function resultsForStudent(studentId){
  const snap = await getDocs(query(collection(db, 'results'), where('studentId', '==', studentId)));
  return snap.docs.map(d => ({ id: d.id, ...d.data() }))
    .sort((a,b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
}

function computeGrade(percentage){
  if (percentage >= 90) return 'A+';
  if (percentage >= 80) return 'A';
  if (percentage >= 70) return 'B';
  if (percentage >= 60) return 'C';
  if (percentage >= 50) return 'D';
  return 'Fail';
}

/* -------------------- BACKUP -------------------- */
async function exportFullDatabase(){
  const [students, classes, feePayments, results] = await Promise.all([
    getAllStudents(), getAllClasses(), allFeePayments(),
    getDocs(collection(db, 'results')).then(s => s.docs.map(d => ({ id: d.id, ...d.data() })))
  ]);
  return {
    exportedAt: new Date().toISOString(),
    school: 'Haseeb School',
    students, classes, feePayments, results
  };
}

function downloadJSON(obj, filename){
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
}

/* -------------------- ATTENDANCE -------------------- */
/**
 * Marks attendance for a batch of students on one date. Upserts —
 * if a record already exists for a student on that date it is
 * updated instead of duplicated (same idea as the fee-payment fix).
 */
async function markAttendance(records){
  let saved = 0;
  for (const r of records){
    const snap = await getDocs(query(
      collection(db, 'attendance'),
      where('studentId', '==', r.studentId),
      where('date', '==', r.date)
    ));
    if (!snap.empty){
      await updateDoc(doc(db, 'attendance', snap.docs[0].id), { status: r.status, updatedAt: serverTimestamp() });
    } else {
      await addDoc(collection(db, 'attendance'), {
        studentId: r.studentId,
        studentNo: r.studentNo || '',
        name: r.name || '',
        classId: r.classId || null,
        className: r.className || '',
        date: r.date,
        status: r.status,
        createdAt: serverTimestamp()
      });
    }
    saved++;
  }
  return { saved };
}

async function getAttendanceForClassDate(classId, date){
  const snap = await getDocs(query(
    collection(db, 'attendance'),
    where('classId', '==', classId),
    where('date', '==', date)
  ));
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

async function getAttendanceForStudent(studentId){
  const snap = await getDocs(query(collection(db, 'attendance'), where('studentId', '==', studentId)));
  return snap.docs.map(d => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
}

function attendanceSummary(records){
  const summary = { present: 0, absent: 0, leave: 0, total: records.length };
  records.forEach(r => { if (summary[r.status] !== undefined) summary[r.status]++; });
  return summary;
}

/* -------------------- NOTICE BOARD -------------------- */
async function addNotice(data){
  const ref = await addDoc(collection(db, 'notices'), {
    title: (data.title || '').trim(),
    message: (data.message || '').trim(),
    createdAt: serverTimestamp()
  });
  return ref.id;
}

async function getAllNotices(){
  const snap = await getDocs(query(collection(db, 'notices'), orderBy('createdAt', 'desc')));
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

async function deleteNotice(id){
  await deleteDoc(doc(db, 'notices', id));
}

/* -------------------- STAFF -------------------- */
async function addStaff(data){
  const ref = await addDoc(collection(db, 'staff'), {
    name: (data.name || '').trim(),
    designation: (data.designation || '').trim(),
    subject: (data.subject || '').trim(),
    phone: (data.phone || '').trim(),
    salary: Number(data.salary || 0),
    joiningDate: (data.joiningDate || '').trim(),
    createdAt: serverTimestamp()
  });
  return ref.id;
}

async function getAllStaff(){
  const snap = await getDocs(query(collection(db, 'staff'), orderBy('createdAt', 'desc')));
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

async function updateStaff(id, data){
  await updateDoc(doc(db, 'staff', id), data);
}

async function deleteStaff(id){
  await deleteDoc(doc(db, 'staff', id));
}

/* -------------------- EXPENSES -------------------- */
async function addExpense(data){
  const ref = await addDoc(collection(db, 'expenses'), {
    category: (data.category || '').trim(),
    description: (data.description || '').trim(),
    itemName: (data.itemName || '').trim(),
    staffId: data.staffId || null,
    staffName: (data.staffName || '').trim(),
    amount: Number(data.amount || 0),
    date: (data.date || '').trim(),
    createdAt: serverTimestamp()
  });
  return ref.id;
}

async function getAllExpenses(){
  const snap = await getDocs(query(collection(db, 'expenses'), orderBy('createdAt', 'desc')));
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

async function deleteExpense(id){
  await deleteDoc(doc(db, 'expenses', id));
}

function totalExpenses(expenses){
  return expenses.reduce((sum, e) => sum + (e.amount || 0), 0);
}

/* -------------------- DELETE STUDENT -------------------- */
/**
 * Deletes a student AND everything tied to them — fee payments and
 * result/marks records — so no orphaned data is left behind in the
 * database.
 */
async function deleteStudent(id){
  const feeSnap = await getDocs(query(collection(db, 'feePayments'), where('studentId', '==', id)));
  for (const d of feeSnap.docs){
    await deleteDoc(doc(db, 'feePayments', d.id));
  }
  const resultSnap = await getDocs(query(collection(db, 'results'), where('studentId', '==', id)));
  for (const d of resultSnap.docs){
    await deleteDoc(doc(db, 'results', d.id));
  }
  await deleteDoc(doc(db, 'students', id));
}

/* -------------------- DELETE CLASS -------------------- */
async function deleteClass(id){
  await deleteDoc(doc(db, 'classes', id));
}

/* -------------------- MONTHLY FINANCIAL REPORT -------------------- */
function tsToYearMonth(ts){
  if (!ts || !ts.seconds) return null;
  const d = new Date(ts.seconds * 1000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

async function feePaymentsInMonth(yearMonth){
  const all = await allFeePayments();
  return all.filter(p => tsToYearMonth(p.createdAt) === yearMonth);
}

async function expensesInMonth(yearMonth){
  const all = await getAllExpenses();
  return all.filter(e => (e.date || '').slice(0, 7) === yearMonth);
}

async function totalStaffSalaries(){
  const staff = await getAllStaff();
  return staff.reduce((sum, s) => sum + Number(s.salary || 0), 0);
}

/**
 * Builds the full monthly financial picture: fees received that
 * month, non-salary expenses recorded that month, total staff
 * salaries (assumed paid every month), and the resulting net
 * balance (what's left after outflows).
 */
async function monthlyFinancialReport(yearMonth){
  const [payments, expenses, salaryTotal] = await Promise.all([
    feePaymentsInMonth(yearMonth),
    expensesInMonth(yearMonth),
    totalStaffSalaries()
  ]);
  const feesReceived = payments.reduce((s, p) => s + (p.amount || 0), 0);
  const expenseTotal = totalExpenses(expenses);
  const totalOutflow = expenseTotal + salaryTotal;
  const netBalance = feesReceived - totalOutflow;
  return { yearMonth, payments, expenses, feesReceived, expenseTotal, salaryTotal, totalOutflow, netBalance };
}
