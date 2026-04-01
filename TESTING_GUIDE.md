## Comprehensive Testing Workflow

### Prerequisites
- Member is logged in
- Member has a cooperative account
- Cooperative has Paystack configured
- Member has added bank details to their profile

---

## 1. Test: Create New Savings Plan

**Expected Behavior**: Member can create a savings plan with UUID

**Steps**:
1. Navigate to Member > Savings
2. Click "New Savings Plan"
3. Fill in:
   - Plan Name: "Emergency Fund"
   - Target Amount: 50000
   - Target Date: 30 days from now
4. Click "Create Plan"

**Expected Result**:
- ✓ Plan appears in savings list
- ✓ UUID is generated correctly
- ✓ Status shows "active"
- ✓ Current amount shows 0
- ✓ No database errors in console

**Validation**:
```
Check browser console for "[v0]" error messages - should be none
```

---

## 2. Test: Deposit to Savings Plan (from Wallet)

**Expected Behavior**: Member can transfer wallet funds to savings

**Prerequisites**:
- Savings plan from Test 1 exists
- Member has wallet balance ≥ 10000

**Steps**:
1. In Savings page, click on the savings plan
2. Click "Add Savings" button
3. Enter amount: 10000
4. Click "Deposit"

**Expected Result**:
- ✓ Savings balance increases to 10000
- ✓ Wallet balance decreases by 10000
- ✓ Transaction appears in history
- ✓ No "Member not found" error

---

## 3. Test: Deposit via Paystack (to Wallet, then to Savings)

**Expected Behavior**: Member can deposit via Paystack and transfer to savings

**Steps**:
1. Navigate to Member > Wallet
2. Click "Deposit Funds"
3. Enter amount: 20000
4. Click "Pay with Paystack"
5. Complete payment in modal (use test card: 4111 1111 1111 1111)
6. Return to app automatically

**Expected Result**:
- ✓ Redirected to deposit verification page (NOT 404)
- ✓ See "Payment Successful" message
- ✓ Amount shows correctly (20000)
- ✓ Can navigate to wallet
- ✓ Wallet shows pending + 20000 during processing
- ✓ After verification, balance updates

---

## 4. Test: Withdrawal Request (Member Side)

**Expected Behavior**: Member can request withdrawal with bank details displayed

**Prerequisites**:
- Member has bank details in profile
- Savings balance > 0

**Steps**:
1. In Savings page, click on plan with balance
2. Click "Withdraw" button
3. Verify bank account shows:
   - Account name
   - Account number
   - Bank name
4. Enter withdrawal amount: 5000
5. Click "Request Withdrawal"

**Expected Result**:
- ✓ Bank details displayed in disbursement box
- ✓ If no bank details, shows error with link to profile
- ✓ Withdrawal request created
- ✓ Status shows "pending"
- ✓ Appears in withdrawal history below

---

## 5. Test: Withdrawal History Visibility

**Expected Behavior**: Member can see all past withdrawal requests

**Steps**:
1. In Savings page, scroll to "Withdrawal Requests" section
2. Review list showing all withdrawal requests

**Expected Result**:
- ✓ Shows all requests (pending, approved, rejected, disbursed)
- ✓ Shows status badge for each
- ✓ Shows creation date
- ✓ Shows rejection reason if applicable
- ✓ Amount shows correctly

---

## 6. Test: Cooperative Views Withdrawal Requests

**Expected Behavior**: Cooperative admin can see incoming withdrawal requests

**Steps**:
1. Login as Cooperative Admin
2. Navigate to Cooperative > Withdrawals
3. Review list of member withdrawal requests

**Expected Result**:
- ✓ Page loads without errors
- ✓ Shows all incoming withdrawal requests
- ✓ Shows member name and amount
- ✓ Shows status filters (Pending, Approved, etc.)

---

## 7. Test: Cooperative Approves & Processes Withdrawal

**Expected Behavior**: Cooperative can approve and process withdrawal

**Steps**:
1. In withdrawal requests list, click on a pending request
2. Click "Approve" button
3. Verify shows:
   - Cooperative account (source): Account name, number, bank
   - Member account (destination): Account name, number, bank
4. Click "Mark as Disbursed"

**Expected Result**:
- ✓ Cooperate bank details shown (source account)
- ✓ Member bank details shown (destination account)
- ✓ Transfer instructions displayed
- ✓ Status updates to "disbursed"
- ✓ Member sees status update in history

---

## 8. Test: Pending Balance Display

**Expected Behavior**: Wallet shows pending deposits

**Steps**:
1. Initiate Paystack deposit but don't complete
2. Navigate to wallet
3. Look at balance display

**Expected Result**:
- ✓ Shows "Available Balance" (completed deposits)
- ✓ Shows "+ XXX pending" (pending deposits) in yellow
- ✓ Pending amount updates when payment completes

---

## 9. Test: Error Handling - No Bank Details

**Expected Behavior**: System prevents withdrawal without bank details

**Steps**:
1. Login as member with NO bank details
2. Try to request withdrawal

**Expected Result**:
- ✓ Withdrawal dialog shows alert: "Bank Details Required"
- ✓ Shows link to profile settings
- ✓ Withdraw button is disabled

---

## 10. Test: Error Handling - Insufficient Balance

**Expected Behavior**: System prevents over-withdrawal

**Steps**:
1. Savings plan has balance: 5000
2. Try to withdraw: 10000

**Expected Result**:
- ✓ Error message: "Insufficient savings balance"
- ✓ Cannot proceed

---

## 11. Test: Transaction History

**Expected Behavior**: All transactions are recorded

**Steps**:
1. Complete a deposit to savings
2. Check transactions table in Supabase
3. Look for entry with:
   - transaction_type: "savings_deposit"
   - status: "completed"
   - amount: 10000

**Expected Result**:
- ✓ Transaction properly recorded
- ✓ Member ID, organization ID, wallet ID all correct (UUIDs)
- ✓ No null values in required fields

---

## 12. Regression Tests

### Test API Session Handling
```bash
# Check logs for any "Member not found" errors
# Should be ZERO if fixes are working
```

### Test UUID Validation
```bash
# All IDs in database should be valid UUIDs:
# - member.id
# - organizations.id
# - savings_plans.id
# Should NOT see string IDs like "COOP001" in UUID fields
```

### Test Database Consistency
```bash
# Verify all records have proper foreign keys:
# - savings_plans.member_id points to valid member
# - savings_plans.organization_id points to valid org
# - transactions.member_id points to valid member
# - withdrawal_requests.member_id points to valid member
```

---

## Success Criteria

All tests pass when:
1. ✓ No "Member not found" errors
2. ✓ All withdrawals show member bank details
3. ✓ All cooperative withdrawals show coop bank details
4. ✓ Paystack verification page loads (no 404)
5. ✓ Pending balance displays correctly
6. ✓ Withdrawal history is visible
7. ✓ All UUIDs are properly formatted
8. ✓ No database constraint violations
9. ✓ All error messages are helpful
10. ✓ Transaction records are complete and accurate
