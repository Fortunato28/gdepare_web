// Interface texts in English, Russian and Serbian (Cyrillic; Latin is made from it exactly, like on Android).
import { toLatin } from './serbian'
import starterNames from '../data/starter-names.json'

export type Lang = 'en' | 'ru' | 'sr' | 'sr_latn'

const en = {
  expenses: 'Expenses', settings: 'Settings', today: 'Today', yesterday: 'Yesterday',
  this_month: 'This month', earlier_months: 'Earlier months', no_expenses: 'No expenses this month yet. Scan a receipt with 📷 or add one with +.',
  add_expense: 'Add expense', edit_expense: 'Edit expense', save: 'Save', cancel: 'Cancel', delete: 'Delete', back: 'Back',
  name: 'Name', name_hint: 'What was it? (optional)', amount: 'Amount', currency: 'Currency', date: 'Date', time: 'Time',
  category: 'Category', account: 'Account', auto: 'Auto', all_of: 'All', new_category: 'New category',
  need_amount: 'Enter the amount', need_category: 'Choose a category', saved: 'Saved', deleted: 'Moved to the trash',
  undo: 'Undo', trash: 'Trash', trash_empty: 'The trash is empty.', restore: 'Restore',
  hide_amounts: 'Hide amounts', show_amounts: 'Show amounts', more: 'More',
  language: 'Language', lang_system: 'As on this device', theme: 'Theme', theme_system: 'As on this device', theme_dark: 'Dark', theme_light: 'Light',
  categories: 'Categories', categories_sub: 'Icons, colours, subcategories', about: 'About',
  export_restore: 'Export & restore', export_sub: 'All your data in one file, or back from one',
  export_title: 'Export', export_text: 'One zip file with the whole database and all receipt photos. The same format as the Android app: it can be restored there and back.',
  export_make: 'Make the export file', export_working: 'Preparing…', export_share: 'Share…', export_download: 'Save the file',
  restore_title: 'Restore from an export', restore_text: 'Replaces everything here with the data from an export file (from this app or from GdePare for Android). What is here now is kept aside and can be brought back.',
  restore_choose: 'Choose the export file…', restore_checking: 'Checking the file…', restore_ok: 'The file is a GdePare export',
  restore_made: 'Made {0}', restore_counts: '{0} expenses · {1} photos', restore_go: 'Restore',
  restore_confirm: 'Replace all data on this device with the export? What is here now is kept aside.',
  restore_not_backup: 'This is not a GdePare export.', restore_newer: 'This export comes from a newer app version. Update this app first.',
  restore_older: 'This export comes from an older Android app version. Update GdePare on Android and export again.',
  restore_damaged: 'The file is damaged.', restore_done: 'Restored',
  saved_copies: 'Data from before a restore', bring_back: 'Bring it back', bring_back_confirm: 'Swap the current data with this copy?',
  storage_warning: 'Your data lives only in this browser on this device. If you remove the app from the home screen, it may be deleted: export now and then.',
  storage_persisted: 'The browser promised to keep the data.', last_export: 'Last export: {0}', never: 'never',
  receipt: 'Receipt', items: 'Products', details: 'Details', company: 'Company', address: 'Address', pib: 'PIB', pfr: 'Receipt number',
  status_pending: 'waiting for download', status_failed: 'download failed', status_no_qr: 'no QR', status_recognized: 'from photo',
  recurring: 'recurring', no_receipt: 'no receipt', from_email: 'from email', refund: 'refund',
  about_text: 'GdePare (“where’s the money?” in Serbian) tracks expenses from Serbian fiscal receipts. This is the web version: it works on iPhone, Android and computers, installed from the browser.',
  about_data: 'Your data stays in this browser on this device. Only a scanned receipt’s QR link leaves it: through the GdePare relay to the Serbian tax office, which sends the receipt back. The relay keeps nothing.',
  install_ios: 'On iPhone: open this page in Safari, tap Share ⎙ and “Add to Home Screen”.',
  source_code: 'Source code', by: 'by Fortunato', version: 'Version {0}',
  coming_soon: 'Coming soon in the web version',
  icon: 'Icon', colour: 'Colour', discard: 'Discard draft', photos: 'Photos', edit: 'Edit', delete_confirm: 'Move this expense to the trash?', uncategorized: 'No category', create: 'Create', inside: 'Inside', top_level: 'Top level',
  scan: 'Scan a receipt', close: 'Close', done: 'Done', from_gallery: 'From photos', take_photo: 'Take a photo',
  camera_hint: 'Point at the QR code on the receipt. No QR? Take a photo.', camera_photos: 'Photos: {0}. Another one, or ✓.',
  camera_denied: 'The camera is not allowed. Allow it in the browser settings, or add a photo with 🖼.',
  camera_unavailable: 'No camera available here. Add a photo with 🖼.',
  scan_saved: 'Receipt saved, downloading it from the tax office', scan_saved_offline: 'Receipt saved; it will download when you are online',
  scan_saved_no_qr: 'Saved without QR', scan_duplicate: 'This receipt was already scanned',
  download_now: 'Download now', retry_download: 'Try again', downloading: 'Downloading…', download_error: 'Last attempt: {0}',
  payment: 'Payment', pay_CASH: 'cash', pay_CARD: 'card', pay_OTHER: 'other', pay_WIRE_TRANSFER: 'transfer', pay_VOUCHER: 'voucher', pay_MOBILE_MONEY: 'mobile', pay_CHECK: 'cheque',
  qr_link: 'QR link',
  start_screen: 'Start screen', start_expenses: 'Expenses', start_camera: 'Camera',
  start_expenses_hint: 'Open the app on your expenses', start_camera_hint: 'Open the app on the camera: point at the QR and that is it. Close it to see your expenses.',
  manual_addition: 'Manual addition', manual_addition_both: '＋ and 🖼 buttons on Expenses', manual_addition_plus: 'Only the ＋ button',
  manual_addition_gallery: 'Only the 🖼 button', manual_addition_none: 'Hidden: only scanning',
  manual_addition_hint: 'Buttons on the Expenses screen. Scanning (📷) is always there.',
  button_manual: '“+” button on Expenses', button_manual_sub: 'Add an expense by hand in one tap',
  button_gallery: 'Photos button on Expenses', button_gallery_sub: 'Import a receipt photo from this device',
  display_size: 'Display size', display_size_hint: 'Makes text, amounts and cards bigger or smaller on every screen. Smaller fits more expenses on the screen. Drag and let go to apply.',
  size_default: 'Default', display_size_sample: 'Groceries · 1,234.50 RSD',
  rules: 'Rules', rules_sub: 'Item names that get a category automatically',
  rules_hint: 'When you set a category for an item, a rule is created for its name. New receipts with the same item get the category automatically. Deleting a rule keeps the categories already set.',
  rules_empty: 'No rules yet. Set a category for a product on a receipt, and a rule appears here.', rule_delete: 'Delete the rule for “{0}”?',
  storage: 'Storage', storage_sub: 'Space used by your data and photos',
  storage_db: 'Database', storage_photos: 'Receipt photos', storage_photos_n: '{0} photos · {1}', storage_total: 'GdePare uses {0} in this browser',
  storage_quota: 'The browser allows up to about {0}.',
  feedback: 'Feedback', feedback_sub: 'Tell what went wrong or what to add',
  feedback_hint: 'Found a bug? Want a feature? Or a bank/wallet notification GdePare should learn to read? Say or type it here and add screenshots. It opens your email app with the letter ready; it is sent from your own address.',
  feedback_speak: 'Speak', feedback_stop: 'Stop', feedback_listening: 'Listening… speak now', feedback_text: 'Your message', feedback_send: 'Send',
  feedback_left: '{0} of {1} left this month', feedback_privacy: 'To {0}. Added: app version, device and browser, language. Nothing about your expenses.',
  feedback_empty: 'Say or type something first', feedback_limit_reached: 'That was {0} this month — more next month',
  feedback_no_speech: 'Dictation isn’t available in this browser: use the microphone on the keyboard.',
  feedback_mic_denied: 'Allow the microphone to dictate', feedback_speech_error: 'Speech recognition failed: {0}',
  feedback_speech_lang: 'This language isn’t available for dictation in this browser', feedback_speech_network: 'No internet for speech recognition',
  feedback_subject: 'GdePare feedback', feedback_add_pictures: 'Add screenshots or photos ({0} of {1})',
  feedback_pictures_privacy: 'Screenshots can show your amounts: turn on privacy mode (👁) first, or crop them.',
  feedback_share_hint: 'With pictures, the share menu opens: choose Mail and put {0} in “To”.', copy_address: 'Copy the address', copied: 'Copied',
  feedback_sent: 'Your email app is open with the letter — thank you!', remove: 'Remove', no_qr_text: 'Reading receipts without a QR code is coming to the web version. For now: Edit and enter the amount.',
} as const

export type Key = keyof typeof en
type Dict = Record<Key, string>

const ru: Dict = {
  expenses: 'Траты', settings: 'Настройки', today: 'Сегодня', yesterday: 'Вчера',
  this_month: 'Этот месяц', earlier_months: 'Прошлые месяцы', no_expenses: 'В этом месяце трат пока нет. Отсканируйте чек 📷 или добавьте трату +.',
  add_expense: 'Новая трата', edit_expense: 'Изменить трату', save: 'Сохранить', cancel: 'Отмена', delete: 'Удалить', back: 'Назад',
  name: 'Название', name_hint: 'Что это было? (необязательно)', amount: 'Сумма', currency: 'Валюта', date: 'Дата', time: 'Время',
  category: 'Категория', account: 'Счёт', auto: 'Авто', all_of: 'Все', new_category: 'Новая категория',
  need_amount: 'Введите сумму', need_category: 'Выберите категорию', saved: 'Сохранено', deleted: 'Перенесено в корзину',
  undo: 'Отменить', trash: 'Корзина', trash_empty: 'Корзина пуста.', restore: 'Восстановить',
  hide_amounts: 'Скрыть суммы', show_amounts: 'Показать суммы', more: 'Ещё',
  language: 'Язык', lang_system: 'Как на устройстве', theme: 'Тема', theme_system: 'Как на устройстве', theme_dark: 'Тёмная', theme_light: 'Светлая',
  categories: 'Категории', categories_sub: 'Иконки, цвета, подкатегории', about: 'О приложении',
  export_restore: 'Экспорт и восстановление', export_sub: 'Все данные в одном файле — или обратно из него',
  export_title: 'Экспорт', export_text: 'Один zip-файл со всей базой и всеми фото чеков. Тот же формат, что у приложения для Android: можно восстановить там и обратно.',
  export_make: 'Создать файл экспорта', export_working: 'Готовлю…', export_share: 'Поделиться…', export_download: 'Сохранить файл',
  restore_title: 'Восстановить из экспорта', restore_text: 'Заменяет всё здесь данными из файла экспорта (из этого приложения или из GdePare для Android). То, что здесь сейчас, откладывается и может быть возвращено.',
  restore_choose: 'Выбрать файл экспорта…', restore_checking: 'Проверяю файл…', restore_ok: 'Это экспорт GdePare',
  restore_made: 'Создан {0}', restore_counts: 'Трат: {0} · фото: {1}', restore_go: 'Восстановить',
  restore_confirm: 'Заменить все данные на этом устройстве данными из экспорта? Текущие данные будут отложены.',
  restore_not_backup: 'Это не экспорт GdePare.', restore_newer: 'Экспорт сделан более новой версией приложения. Сначала обновите это приложение.',
  restore_older: 'Экспорт сделан старой версией приложения для Android. Обновите GdePare на Android и сделайте экспорт снова.',
  restore_damaged: 'Файл повреждён.', restore_done: 'Восстановлено',
  saved_copies: 'Данные до восстановления', bring_back: 'Вернуть', bring_back_confirm: 'Поменять текущие данные на эту копию?',
  storage_warning: 'Данные хранятся только в этом браузере на этом устройстве. Если удалить приложение с экрана «Домой», они могут пропасть: время от времени делайте экспорт.',
  storage_persisted: 'Браузер обещал сохранить данные.', last_export: 'Последний экспорт: {0}', never: 'никогда',
  receipt: 'Чек', items: 'Товары', details: 'Подробности', company: 'Компания', address: 'Адрес', pib: 'ПИБ', pfr: 'Номер чека',
  status_pending: 'ожидает загрузки', status_failed: 'ошибка загрузки', status_no_qr: 'без QR', status_recognized: 'с фото',
  recurring: 'регулярная', no_receipt: 'без чека', from_email: 'из письма', refund: 'возврат',
  about_text: 'GdePare («где деньги?» по-сербски) учитывает траты по сербским фискальным чекам. Это веб-версия: работает на iPhone, Android и компьютерах, устанавливается из браузера.',
  about_data: 'Ваши данные остаются в этом браузере на этом устройстве. Уходит только ссылка из QR отсканированного чека: через ретранслятор GdePare в налоговую Сербии, которая присылает чек. Ретранслятор ничего не хранит.',
  install_ios: 'На iPhone: откройте эту страницу в Safari, нажмите «Поделиться» ⎙ и «На экран „Домой“».',
  source_code: 'Исходный код', by: 'by Fortunato', version: 'Версия {0}',
  coming_soon: 'Скоро в веб-версии',
  icon: 'Иконка', colour: 'Цвет', discard: 'Сбросить черновик', photos: 'Фото', edit: 'Изменить', delete_confirm: 'Перенести трату в корзину?', uncategorized: 'Без категории', create: 'Создать', inside: 'Внутри', top_level: 'Верхний уровень',
  scan: 'Сканировать чек', close: 'Закрыть', done: 'Готово', from_gallery: 'Из фото', take_photo: 'Сфотографировать',
  camera_hint: 'Наведите на QR-код чека. Нет QR? Сфотографируйте.', camera_photos: 'Фото: {0}. Ещё одно или ✓.',
  camera_denied: 'Камера не разрешена. Разрешите её в настройках браузера или добавьте фото через 🖼.',
  camera_unavailable: 'Камеры нет. Добавьте фото через 🖼.',
  scan_saved: 'Чек сохранён, загружаю из налоговой', scan_saved_offline: 'Чек сохранён; загрузится, когда появится интернет',
  scan_saved_no_qr: 'Сохранено без QR', scan_duplicate: 'Этот чек уже сканировали',
  download_now: 'Загрузить сейчас', retry_download: 'Попробовать ещё раз', downloading: 'Загружаю…', download_error: 'Последняя попытка: {0}',
  payment: 'Оплата', pay_CASH: 'наличные', pay_CARD: 'карта', pay_OTHER: 'другое', pay_WIRE_TRANSFER: 'перевод', pay_VOUCHER: 'ваучер', pay_MOBILE_MONEY: 'телефон', pay_CHECK: 'чек',
  qr_link: 'Ссылка из QR',
  start_screen: 'Стартовый экран', start_expenses: 'Траты', start_camera: 'Камера',
  start_expenses_hint: 'Открывать приложение на тратах', start_camera_hint: 'Открывать приложение на камере: навёл на QR — и готово. Закройте камеру, чтобы увидеть траты.',
  manual_addition: 'Ручное добавление', manual_addition_both: 'Кнопки ＋ и 🖼 на «Тратах»', manual_addition_plus: 'Только кнопка ＋',
  manual_addition_gallery: 'Только кнопка 🖼', manual_addition_none: 'Скрыты: только сканирование',
  manual_addition_hint: 'Кнопки на экране «Траты». Сканирование (📷) есть всегда.',
  button_manual: 'Кнопка «+» на «Тратах»', button_manual_sub: 'Ручная трата одним нажатием',
  button_gallery: 'Кнопка фото на «Тратах»', button_gallery_sub: 'Загрузить фото чека с этого устройства',
  display_size: 'Размер интерфейса', display_size_hint: 'Делает текст, суммы и карточки крупнее или мельче на всех экранах. Мельче — больше трат на экране. Потяните и отпустите, чтобы применить.',
  size_default: 'По умолчанию', display_size_sample: 'Продукты · 1 234,50 RSD',
  rules: 'Правила', rules_sub: 'Названия товаров, которые получают категорию сами',
  rules_hint: 'Когда вы ставите позиции категорию, для её названия создаётся правило. Новые чеки с этой позицией получают категорию сами. Удаление правила не меняет уже поставленные категории.',
  rules_empty: 'Правил пока нет. Поставьте категорию товару в чеке — правило появится здесь.', rule_delete: 'Удалить правило для «{0}»?',
  storage: 'Хранилище', storage_sub: 'Сколько места занимают данные и фото',
  storage_db: 'База данных', storage_photos: 'Фото чеков', storage_photos_n: '{0} фото · {1}', storage_total: 'GdePare занимает {0} в этом браузере',
  storage_quota: 'Браузер разрешает примерно до {0}.',
  feedback: 'Обратная связь', feedback_sub: 'Расскажите, что не так или что добавить',
  feedback_hint: 'Нашли баг? Нужна функция? Или уведомление банка/кошелька, которое GdePare должно научиться читать? Скажите или напишите здесь и приложите скриншоты. Откроется ваше почтовое приложение с готовым письмом — оно уйдёт с вашего адреса.',
  feedback_speak: 'Сказать', feedback_stop: 'Стоп', feedback_listening: 'Слушаю… говорите', feedback_text: 'Ваше сообщение', feedback_send: 'Отправить',
  feedback_left: 'Осталось {0} из {1} в этом месяце', feedback_privacy: 'Адрес: {0}. Добавляется: версия приложения, устройство и браузер, язык. Ничего о ваших тратах.',
  feedback_empty: 'Сначала скажите или напишите что-нибудь', feedback_limit_reached: 'В этом месяце уже {0} — остальное в следующем',
  feedback_no_speech: 'Диктовка в этом браузере недоступна: используйте микрофон на клавиатуре.',
  feedback_mic_denied: 'Разрешите микрофон, чтобы диктовать', feedback_speech_error: 'Ошибка распознавания речи: {0}',
  feedback_speech_lang: 'Этот язык недоступен для диктовки в этом браузере', feedback_speech_network: 'Нет интернета для распознавания речи',
  feedback_subject: 'Отзыв о GdePare', feedback_add_pictures: 'Добавить скриншоты или фото ({0} из {1})',
  feedback_pictures_privacy: 'На скриншотах могут быть ваши суммы: сначала включите режим приватности (👁) или обрежьте их.',
  feedback_share_hint: 'С картинками откроется меню «Поделиться»: выберите «Почту» и укажите {0} в поле «Кому».', copy_address: 'Скопировать адрес', copied: 'Скопировано',
  feedback_sent: 'Почтовое приложение открыто с письмом — спасибо!', remove: 'Убрать', no_qr_text: 'Чтение чеков без QR-кода появится в веб-версии позже. Пока: «Изменить» и введите сумму.',
}

const sr: Dict = {
  expenses: 'Трошкови', settings: 'Подешавања', today: 'Данас', yesterday: 'Јуче',
  this_month: 'Овај месец', earlier_months: 'Ранији месеци', no_expenses: 'Овог месеца још нема трошкова. Скенирајте рачун 📷 или додајте трошак +.',
  add_expense: 'Нови трошак', edit_expense: 'Измени трошак', save: 'Сачувај', cancel: 'Откажи', delete: 'Обриши', back: 'Назад',
  name: 'Назив', name_hint: 'Шта је то било? (није обавезно)', amount: 'Износ', currency: 'Валута', date: 'Датум', time: 'Време',
  category: 'Категорија', account: 'Рачун', auto: 'Ауто', all_of: 'Све', new_category: 'Нова категорија',
  need_amount: 'Унесите износ', need_category: 'Изаберите категорију', saved: 'Сачувано', deleted: 'Премештено у корпу',
  undo: 'Опозови', trash: 'Корпа', trash_empty: 'Корпа је празна.', restore: 'Врати',
  hide_amounts: 'Сакриј износе', show_amounts: 'Прикажи износе', more: 'Још',
  language: 'Језик', lang_system: 'Као на уређају', theme: 'Тема', theme_system: 'Као на уређају', theme_dark: 'Тамна', theme_light: 'Светла',
  categories: 'Категорије', categories_sub: 'Иконе, боје, поткатегорије', about: 'О апликацији',
  export_restore: 'Извоз и враћање', export_sub: 'Сви подаци у једној датотеци — или назад из ње',
  export_title: 'Извоз', export_text: 'Једна zip датотека са целом базом и свим фотографијама рачуна. Исти формат као апликација за Android: може да се врати тамо и назад.',
  export_make: 'Направи датотеку извоза', export_working: 'Припремам…', export_share: 'Подели…', export_download: 'Сачувај датотеку',
  restore_title: 'Врати из извоза', restore_text: 'Замењује све овде подацима из датотеке извоза (из ове апликације или из GdePare за Android). Оно што је сада овде склања се и може да се врати.',
  restore_choose: 'Изабери датотеку извоза…', restore_checking: 'Проверавам датотеку…', restore_ok: 'Ово је извоз GdePare',
  restore_made: 'Направљен {0}', restore_counts: 'Трошкова: {0} · фотографија: {1}', restore_go: 'Врати',
  restore_confirm: 'Заменити све податке на овом уређају подацима из извоза? Садашњи подаци се склањају.',
  restore_not_backup: 'Ово није извоз GdePare.', restore_newer: 'Извоз је направила новија верзија апликације. Прво ажурирајте ову апликацију.',
  restore_older: 'Извоз је направила старија верзија апликације за Android. Ажурирајте GdePare на Android-у и поново направите извоз.',
  restore_damaged: 'Датотека је оштећена.', restore_done: 'Враћено',
  saved_copies: 'Подаци пре враћања', bring_back: 'Врати их', bring_back_confirm: 'Заменити садашње податке овом копијом?',
  storage_warning: 'Подаци се чувају само у овом прегледачу на овом уређају. Ако уклоните апликацију са почетног екрана, могу да нестану: повремено направите извоз.',
  storage_persisted: 'Прегледач је обећао да ће чувати податке.', last_export: 'Последњи извоз: {0}', never: 'никада',
  receipt: 'Рачун', items: 'Производи', details: 'Детаљи', company: 'Предузеће', address: 'Адреса', pib: 'ПИБ', pfr: 'Број рачуна',
  status_pending: 'чека преузимање', status_failed: 'преузимање није успело', status_no_qr: 'без QR', status_recognized: 'са фотографије',
  recurring: 'редован', no_receipt: 'без рачуна', from_email: 'из мејла', refund: 'повраћај',
  about_text: 'GdePare прати трошкове са српских фискалних рачуна. Ово је веб верзија: ради на iPhone-у, Android-у и рачунарима, инсталира се из прегледача.',
  about_data: 'Ваши подаци остају у овом прегледачу на овом уређају. Одлази само линк из QR кода скенираног рачуна: преко GdePare посредника до Пореске управе, која враћа рачун. Посредник ништа не чува.',
  install_ios: 'На iPhone-у: отворите ову страницу у Safari-ју, додирните Подели ⎙ и „Додај на почетни екран“.',
  source_code: 'Изворни код', by: 'by Fortunato', version: 'Верзија {0}',
  coming_soon: 'Ускоро у веб верзији',
  icon: 'Икона', colour: 'Боја', discard: 'Одбаци нацрт', photos: 'Фотографије', edit: 'Измени', delete_confirm: 'Преместити трошак у корпу?', uncategorized: 'Без категорије', create: 'Направи', inside: 'Унутар', top_level: 'Највиши ниво',
  scan: 'Скенирај рачун', close: 'Затвори', done: 'Готово', from_gallery: 'Из фотографија', take_photo: 'Сликај',
  camera_hint: 'Усмерите на QR код рачуна. Нема QR кода? Сликајте рачун.', camera_photos: 'Фотографија: {0}. Још једна или ✓.',
  camera_denied: 'Камера није дозвољена. Дозволите је у подешавањима прегледача или додајте фотографију преко 🖼.',
  camera_unavailable: 'Камера није доступна. Додајте фотографију преко 🖼.',
  scan_saved: 'Рачун је сачуван, преузимам га од Пореске управе', scan_saved_offline: 'Рачун је сачуван; преузеће се кад будете на интернету',
  scan_saved_no_qr: 'Сачувано без QR кода', scan_duplicate: 'Овај рачун је већ скениран',
  download_now: 'Преузми сада', retry_download: 'Покушај поново', downloading: 'Преузимам…', download_error: 'Последњи покушај: {0}',
  payment: 'Плаћање', pay_CASH: 'готовина', pay_CARD: 'картица', pay_OTHER: 'друго', pay_WIRE_TRANSFER: 'пренос', pay_VOUCHER: 'ваучер', pay_MOBILE_MONEY: 'телефон', pay_CHECK: 'чек',
  qr_link: 'Линк из QR кода',
  start_screen: 'Почетни екран', start_expenses: 'Трошкови', start_camera: 'Камера',
  start_expenses_hint: 'Отвори апликацију на трошковима', start_camera_hint: 'Отвори апликацију на камери: усмери ка QR и готово. Затворите камеру да видите трошкове.',
  manual_addition: 'Ручно додавање', manual_addition_both: 'Дугмад ＋ и 🖼 на „Трошковима“', manual_addition_plus: 'Само дугме ＋',
  manual_addition_gallery: 'Само дугме 🖼', manual_addition_none: 'Сакривено: само скенирање',
  manual_addition_hint: 'Дугмад на екрану „Трошкови“. Скенирање (📷) је увек ту.',
  button_manual: 'Дугме „+“ на „Трошковима“', button_manual_sub: 'Ручни трошак једним додиром',
  button_gallery: 'Дугме фотографија на „Трошковима“', button_gallery_sub: 'Увоз фотографије рачуна са овог уређаја',
  display_size: 'Величина приказа', display_size_hint: 'Повећава или смањује текст, износе и картице на свим екранима. Мање — више трошкова на екрану. Превуците и пустите да примените.',
  size_default: 'Подразумевано', display_size_sample: 'Намирнице · 1.234,50 RSD',
  rules: 'Правила', rules_sub: 'Називи производа који сами добијају категорију',
  rules_hint: 'Када ставци одредите категорију, за њен назив се прави правило. Нови рачуни са истом ставком сами добијају категорију. Брисање правила не мења већ одређене категорије.',
  rules_empty: 'Још нема правила. Одредите категорију производу на рачуну — правило ће се појавити овде.', rule_delete: 'Обрисати правило за „{0}“?',
  storage: 'Простор', storage_sub: 'Колико простора заузимају подаци и фотографије',
  storage_db: 'База података', storage_photos: 'Фотографије рачуна', storage_photos_n: '{0} фотографија · {1}', storage_total: 'GdePare заузима {0} у овом прегледачу',
  storage_quota: 'Прегледач дозвољава отприлике до {0}.',
  feedback: 'Повратне информације', feedback_sub: 'Реците шта не ради или шта да додамо',
  feedback_hint: 'Нашли сте грешку? Треба вам функција? Или обавештење банке/новчаника које GdePare треба да научи да чита? Реците или напишите овде и приложите снимке екрана. Отвориће се ваша апликација за пошту са спремним писмом — шаље се са ваше адресе.',
  feedback_speak: 'Говори', feedback_stop: 'Стоп', feedback_listening: 'Слушам… говорите', feedback_text: 'Ваша порука', feedback_send: 'Пошаљи',
  feedback_left: 'Преостало {0} од {1} овог месеца', feedback_privacy: 'Адреса: {0}. Додаје се: верзија апликације, уређај и прегледач, језик. Ништа о вашим трошковима.',
  feedback_empty: 'Прво реците или напишите нешто', feedback_limit_reached: 'Овог месеца већ {0} — остало следећег месеца',
  feedback_no_speech: 'Диктирање није доступно у овом прегледачу: користите микрофон на тастатури.',
  feedback_mic_denied: 'Дозволите микрофон да бисте диктирали', feedback_speech_error: 'Грешка препознавања говора: {0}',
  feedback_speech_lang: 'Овај језик није доступан за диктирање у овом прегледачу', feedback_speech_network: 'Нема интернета за препознавање говора',
  feedback_subject: 'Утисци о GdePare', feedback_add_pictures: 'Додај снимке екрана или фотографије ({0} од {1})',
  feedback_pictures_privacy: 'На снимцима екрана могу бити ваши износи: прво укључите режим приватности (👁) или их исеците.',
  feedback_share_hint: 'Са сликама се отвара мени за дељење: изаберите Пошту и упишите {0} у поље „За“.', copy_address: 'Копирај адресу', copied: 'Копирано',
  feedback_sent: 'Апликација за пошту је отворена са писмом — хвала!', remove: 'Уклони', no_qr_text: 'Читање рачуна без QR кода стиже у веб верзију касније. За сада: Измени и унесите износ.',
}

const latin = Object.fromEntries(Object.entries(sr).map(([k, v]) => [k, toLatin(v)])) as Dict
const DICTS: Record<Lang, Dict> = { en, ru, sr, sr_latn: latin }

export function systemLang(): Lang {
  for (const l of navigator.languages ?? [navigator.language]) {
    const s = l.toLowerCase()
    if (s.startsWith('ru')) return 'ru'
    if (s.startsWith('sr')) return s.includes('latn') ? 'sr_latn' : 'sr'
    if (s.startsWith('en')) return 'en'
  }
  return 'en'
}

let current: Lang = 'en'
export function setLang(l: Lang) { current = l; document.documentElement.lang = l === 'sr_latn' ? 'sr-Latn' : l }
export function lang(): Lang { return current }

export function isKey(k: string): k is Key { return k in en }

export function t(key: Key, ...args: (string | number)[]): string {
  let s: string = DICTS[current][key] ?? en[key]
  args.forEach((a, i) => { s = s.replace(`{${i}}`, String(a)) })
  return s
}

/** Locale for dates. */
export function locale(): string {
  return current === 'sr_latn' ? 'sr-Latn-RS' : current === 'sr' ? 'sr-Cyrl-RS' : current === 'ru' ? 'ru-RU' : 'en-GB'
}

type Names = Record<string, Record<Lang, string>>
const NAMES = starterNames as Names

/** Starter categories still carrying a starter name are renamed into [l] (Android StarterNames.apply). */
export function starterRenames(rows: { id: number; stableKey: string | null; name: string }[], l: Lang): [number, string][] {
  const out: [number, string][] = []
  for (const r of rows) {
    const n = r.stableKey ? NAMES[r.stableKey] : undefined
    if (!n) continue
    const target = n[l]
    if (r.name !== target && Object.values(n).includes(r.name)) out.push([r.id, target])
  }
  return out
}
