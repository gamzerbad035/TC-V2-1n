# Administrator Troubleshooting Guide
## Quick Reference for Common Issues

---

## LOAN PRODUCT CREATION ISSUES

### Problem: "Cannot create loan product"

#### Quick Fix Steps:
1. **Open Browser Console** (Press F12, click "Console" tab)
2. **Try creating the loan product again**
3. **Look for red error messages**

#### Common Errors:

**Error: "Organization ID is required"**
- **Fix:** Log out and log back in
- **Why:** Your session expired

**Error: "duplicate key value violates unique constraint"**
- **Fix:** Change the loan product code (e.g., "PL001" → "PL002")
- **Why:** That code already exists

**Error: "Minimum amount cannot be greater than maximum amount"**
- **Fix:** Make sure Min Amount < Max Amount
- **Example:** Min: ₦10,000, Max: ₦100,000 ✅

**Error: "Minimum duration cannot be greater than maximum duration"**
- **Fix:** Make sure Min Duration < Max Duration
- **Example:** Min: 1 month, Max: 12 months ✅

---

## MEMBER PROFILE UPDATE ISSUES

### Problem: "Cannot update member profile"

#### Quick Fix Steps:
1. **Open Browser Console** (Press F12)
2. **Click "Save Changes" again**
3. **Look for green success message or red error**

#### Common Errors:

**Error: "Organization ID required"**
- **Fix:** Refresh the page and try again
- **Why:** Session issue

**Error: "Failed to update member"**
- **Fix:** Check which field is causing the problem
- **Check:** Email format, phone number format, date format

**No error but changes don't save**
- **Fix:** Refresh the page to see if changes actually saved
- **Check:** Look in the "Overview" tab to see all current values

---

## VIEWING COMPLETE MEMBER DETAILS

### New Member Profile Features

When you open a member's profile, you now see 6 tabs:

#### 1. **Overview Tab** (NEW!)
Shows everything at once:
- Profile picture (if uploaded)
- Email, phone, date of birth
- Address, occupation, employer
- Monthly income & contribution
- Next of kin details
- Banking information
- Member since date

#### 2. **Personal Tab**
Edit: Name, DOB, Status, Monthly Contribution

#### 3. **Contact Tab**
Edit: Email, Phone, Address

#### 4. **Employment Tab**
Edit: Occupation, Employer, Monthly Income

#### 5. **Banking Tab** (NEW!)
Edit: Account Name, Account Number, Bank Code

#### 6. **Next of Kin Tab**
Edit: Emergency contact details

---

## CHECKING IF SOMETHING WORKED

### Did the loan product get created?
1. Go to "Loan Products" page
2. Look for the new product in the list
3. If you see it → Success! ✅
4. If you don't see it → Check console for errors

### Did the member update save?
1. Click "Save Changes"
2. Look for green success message
3. Go to "Overview" tab
4. Check if the values updated
5. If yes → Success! ✅

---

## WHEN TO CONTACT SUPPORT

Contact technical support if:

❌ Console shows: "Internal server error"
❌ Page completely stops responding
❌ Same error appears after trying all fixes
❌ Database connection errors
❌ Cannot log in at all

**What to send:**
1. Screenshot of the error message
2. Screenshot of the console (F12)
3. What you were trying to do
4. Which member/loan product (ID if available)

---

## KEYBOARD SHORTCUTS

- **F12** - Open browser developer tools
- **Ctrl+Shift+C** - Inspect element
- **Ctrl+R** or **F5** - Refresh page
- **Ctrl+Shift+R** - Hard refresh (clears cache)

---

## TIPS FOR SUCCESS

✅ **Always check the Overview tab** to see all member details  
✅ **Use unique codes** for each loan product  
✅ **Validate amounts** before submitting (min < max)  
✅ **Keep console open** when testing new features  
✅ **Refresh the page** if something looks wrong  
✅ **Log out and back in** if you get "Unauthorized" errors

---

**Last Updated:** January 29, 2026  
**Version:** 1.0
