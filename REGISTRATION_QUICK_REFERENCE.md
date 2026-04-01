# Member Registration - Quick Reference Card

## 🚀 How to Use (For Admins)

```
Dashboard → Member Registration → Copy Link → Share with Members
```

## ❌ Common Errors & Fixes

| Error | Cause | Fix |
|-------|-------|-----|
| "Invalid signup link" | No reg_id in URL | Check URL: `/member/signup?reg_id=REG######` |
| "Invalid format REG######" | Wrong format | Format must be REG + 6 digits (e.g., REG835699) |
| "Organization not found" | ID doesn't exist | Copy from dashboard - don't manually type |
| "Registration currently [status]" | Org not active | Admin needs to activate cooperative |
| "Subscription not active" | Payment needed | Admin must complete payment |

## 🔍 Quick Diagnostics

### Is the link working?
```
✓ Go to Dashboard → Member Registration
✓ Click "Test Link" button
✓ Should show signup form
✗ If shows error, check registration ID matches
```

### Check browser console
```
Press F12 → Console
Look for "[v0]" logs
Share with support if troubleshooting
```

### Test API directly
```javascript
// Paste in browser console:
fetch('/api/cooperative/verify?registration_id=REG835699')
  .then(r => r.json())
  .then(d => console.log(d))
```

## 📋 Registration ID Format

| Part | Format | Example |
|------|--------|---------|
| Prefix | REG | REG |
| Number | 6 digits | 835699 |
| Full ID | REG + 6 digits | REG835699 |

## 🔗 Registration Link Format

```
https://yourdomain.com/member/signup?reg_id=REG835699
                                      ↑
                            URL parameter name
                            (must be "reg_id")
```

## 📱 Sharing Options

| Method | Steps |
|--------|-------|
| **Copy Link** | Click "Copy" in dashboard |
| **Copy ID Only** | Click Copy next to REG###### |
| **Share** | Click "Share" button (native sharing) |
| **Test** | Click "Test Link" to verify |
| **Manual** | Type URL manually in browser |

## 🛠️ Troubleshooting Checklist

- [ ] Registration ID shows in dashboard
- [ ] URL parameter is "reg_id" (not "registration_id" or "coop")
- [ ] Registration ID format is REG######
- [ ] No extra spaces in ID
- [ ] Organization status is "active"
- [ ] Subscription status is "active"
- [ ] Browser allows clipboard access
- [ ] Network connection is working

## 📞 When to Contact Support

| Situation | Action |
|-----------|--------|
| Can't find registration link | Check dashboard under "Member Registration" |
| Link doesn't work after testing | Share browser console logs ([v0] messages) |
| Org status not active | Contact admin to complete setup |
| Database issue suspected | Run SQL query, share results with support |

## 💻 SQL Queries for Support

### Verify Registration ID Exists
```sql
SELECT member_registration_id, name, status 
FROM organizations 
WHERE member_registration_id = 'REG835699';
```

### Check All Organization Registration IDs
```sql
SELECT id, name, cooperative_id, member_registration_id, status 
FROM organizations 
ORDER BY created_at DESC LIMIT 10;
```

### Check Organization Status
```sql
SELECT id, name, status, subscription_status 
FROM organizations 
WHERE cooperative_id = 'COOP58672283';
```

## 🎯 Success Indicators

✅ Link shows cooperative name
✅ Signup form displays
✅ Member can fill out form
✅ Registration completes successfully
✅ Member shows in "Pending" members list

## 🚫 Failure Points

❌ "No registration ID in URL" → Check URL parameter
❌ "Invalid format" → Verify REG######
❌ "Not found" → Verify ID in dashboard
❌ "Not active" → Contact admin
❌ "Subscription not active" → Admin pays bill

## 📊 Registration Flow

```
Admin shares link
    ↓
Member clicks link
    ↓
System verifies Registration ID
    ├─ Invalid? → Error message
    ├─ Not found? → Error message
    ├─ Inactive? → Error message
    └─ Valid? → Show signup form
    ↓
Member fills form & registers
    ↓
Account created (pending approval)
    ↓
Admin approves member
    ↓
Member activated ✅
```

## 📚 Complete Documentation

- **For Full Details**: See `REGISTRATION_DEBUGGING_GUIDE.md`
- **For Implementation**: See `REGISTRATION_SOLUTIONS_IMPLEMENTED.md`
- **For Technical Analysis**: See `REGISTRATION_LINK_ANALYSIS.md`

## 🆘 Emergency Debug Steps

1. Open DevTools (F12)
2. Go to Console tab
3. Paste and run:
   ```javascript
   const params = new URLSearchParams(window.location.search);
   console.log("[v0] URL Params:", Object.fromEntries(params));
   fetch('/api/cooperative/verify?registration_id=REG835699')
     .then(r => r.json())
     .then(d => console.log("[v0] API Response:", d));
   ```
4. Share the console output with support

---

**Last Updated**: 2024-04-01
**Version**: 1.0
**Status**: ✅ Production Ready

