# آخر تعديلات الواجهة

- حذف صفحة العروض والأسعار من المسارات والتنقل.
- حذف صفحة حجز الملعب وصفحة حجوزاتي من المسارات والتنقل.
- أصبح بدء تسجيل التدريب من صفحة الملاعب فقط.
- زر "تسجيل تمرين" في كارت الملعب ينقل إلى تفاصيل تدريب اللعبة على نفس الملعب.
- صفحة تفاصيل التدريب تعرض المواعيد فقط من غير اختيار موعد.
- الإدارة هي التي تحدد الموعد النهائي بعد مراجعة الطلب.
- اختيار الكابتن ما زال متاحًا، مع صفحة CV كاملة لكل كابتن.
- تمرير الملعب المختار إلى صفحة الكابتن ثم نموذج التسجيل.
- حفظ اسم ورقم الملعب داخل طلب التدريب وعرضه في صفحة المستخدم والإدارة.
- إضافة برامج ومدربين لكرة القدم والفولتا والباد بول لتغطية كل الملاعب الموجودة.

## Notification center update

- Added `/notifications` as a protected user page.
- Added a notification bell in the navbar with an unread badge.
- Users can filter unread notifications, mark all as read, open, delete, or clear notifications.
- Notification inbox and unread count use the backend API.
- SignalR connects to `/hubs/notifications` and handles `NotificationReceived` events carrying the notification DTO.

## Coach selection removed
- Coach cards and CV pages are now view-only.
- Users can register without selecting a coach.
- The administration assigns the coach and final appointment after reviewing the request.
- Coach cards were made smaller and more compact.
- Coach cards and profiles load active coach data from the backend API.


## Court catalog update
- Public court cards and detail pages load the active court catalog from the backend API.
- Training registration uses the backend court GUID returned by the catalog.
