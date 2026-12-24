# Demo script and viva

## One-minute recording

Use an empty workspace and sample data. Keep unrelated tabs, real contact details and passwords outside the recording.

| Time | Show | Say |
| --- | --- | --- |
| 0–10 s | Scanner | “I’m Ganesh Yadav. My CodeAlpha cloud computing project, ClearSift, checks records before they enter a database.” |
| 10–20 s | Rows 1 and 3 | “These rows use different capitalization and phone formats. After normalization the data matches, so the second copy is excluded.” |
| 20–32 s | Needs review, row 5 | “Kavya and Priya share a phone number. After verifying that they are different people, I can keep both.” |
| 32–42 s | Invalid, row 6 | “This email is incomplete. I’ll correct it and run the check again.” |
| 42–55 s | Save and Database | “Eighteen records are now ready. I can export them or save them. The database checks the submission again to prevent duplicate writes.” |
| 55–65 s | Scanner, then History | “Saving the same data again would add zero records. I can also review the import summary and undo this batch.” |

For the cloud demonstration, use the hosted version and show **Cloud connected**. In the standalone file, describe the storage as **local IndexedDB**.

## Viva answers

**What is data redundancy?** It is unnecessary repetition of the same information. It may waste storage or cause conflicting updates.

**What is a false positive?** A match that looks like a duplicate even though both records are valid. Two people sharing a phone number are a simple example.

**Why compare with saved records?** Checking one CSV alone misses repeated data from previous imports.

**How does the algorithm work?** It standardizes field names and values, sorts the normalized fields to get one consistent representation, and builds lookup maps for exact data, name, email, ID and phone. Every new row is checked against saved and accepted rows.

**What is the complexity?** With a fixed number of fields and average constant-time map lookups, scanning takes approximately O(n + m) time and space for n incoming rows and m saved rows. Sorting the fields adds O(k log k) work per row when the field count k varies.

**What happens if two tabs save at once?** Each save has a revision number. The database allows only one event per revision in a workspace. A stale request must refresh and rescan. Unique constraints also protect normalized records, emails and IDs.

**Where is the cloud part?** A Worker runs the server code and a D1 database stores verified rows and history. The server repeats validation before writing.

**What can be improved?** The rules could be extended with configurable identifiers, country-aware phone normalization and checks for spelling variations. Ambiguous matches would still need review.
