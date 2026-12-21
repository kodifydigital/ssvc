// The club's Privacy Notice and Terms & Conditions (PDPA 2010, Malaysia), in English and Bahasa Malaysia.
// IMPORTANT: have these texts checked by the club committee (and a lawyer if possible) before relying on them. When they change in a way that needs
// fresh agreement, change CONSENT_VERSION in server/legal.js: every member is then asked to accept again.
export { CONSENT_VERSION } from '../../server/legal.js'

/** Fill these in with the club's official details. They appear at the bottom of both documents. */
export const CLUB = {
  name: 'Shrimp Spikers Volleyball Club (SSVC)',
  contactEmail: '', // e.g. 'admin@yourclub.com'. Leave empty to show "contact the club admin on WhatsApp" instead.
  address: '', // optional postal address
}
export const UPDATED = '21 December 2026'

export type Lang = 'en' | 'ms'
export interface Section { h: string; p?: string[]; ul?: string[] }
export interface Doc { title: string; intro: string; sections: Section[] }

const contactEn = () => (CLUB.contactEmail ? `Email: ${CLUB.contactEmail}.` : 'Message the club admin on the WhatsApp contact shown on the payment page of this app.') + (CLUB.address ? ` Address: ${CLUB.address}.` : '')
const contactMs = () => (CLUB.contactEmail ? `E-mel: ${CLUB.contactEmail}.` : 'Hubungi admin kelab melalui WhatsApp yang dipaparkan pada halaman pembayaran aplikasi ini.') + (CLUB.address ? ` Alamat: ${CLUB.address}.` : '')

export const PRIVACY: Record<Lang, Doc> = {
  en: {
    title: 'Privacy Notice',
    intro: `This notice explains how ${CLUB.name} ("SSVC", "the club", "we") collects and uses your personal data through this web app, as required by the Personal Data Protection Act 2010 of Malaysia (PDPA). It is provided in English and Bahasa Malaysia.`,
    sections: [
      { h: '1. Personal data we collect', ul: [
        'Account: your email address. Your password is handled only by our sign-in provider (Clerk). We never see it and never store it.',
        'Registration: full name, NRIC number, date of birth, gender, and phone / WhatsApp number.',
        'Volleyball information: whether you have played before, preferred positions, tournament experience, other clubs or teams, your reason for joining, readiness for training and tournaments, and your agreement to the club rules.',
        'Membership and payments: membership number, status and dates, payment amounts and whether an admin approved them (and which admin), event fees and refunds. Payment receipts are sent to the admin on WhatsApp, outside this app. We do not store card or online banking details.',
        'Events: the events you joined, waiting-list status and attendance.',
        'Notifications: the messages we send you and, if you switch on alerts, a technical identifier of your phone or browser so alerts can be delivered.',
        'Technical data: standard server logs (such as IP address and browser type) kept by our hosting and sign-in providers for security.',
      ], p: ['You give us this data voluntarily. If you do not give the data we ask for, we cannot register you as a member.'] },
      { h: '2. Why we use your data', ul: [
        'to create and manage your membership and to verify your identity, including to prevent duplicate registrations;',
        'to run club events: places, the waiting list, payment and refund checks, and attendance;',
        'to send you notices: approvals, payment reminders, membership renewals, and event and club announcements;',
        'to keep the club\'s accounts and produce summary financial reports;',
        'to keep the app secure and prevent misuse; and',
        'to meet our legal obligations.',
      ], p: ['We do not sell your personal data and we do not use it for advertising.'] },
      { h: '3. Who we share it with', ul: [
        'Club admins and committee members, only as far as they need it to run the club. Their actions in the app are logged.',
        'Service providers that process data for us: Clerk (sign-in and account security), Cloudflare (hosting), Neon (database, hosted in Singapore), and the push-notification services of your phone or browser maker (for example Google, Apple, Microsoft, Mozilla) to deliver alerts.',
        'Event or tournament organisers and insurers, only where this is needed for you to take part in an activity and is allowed by law.',
        'Government or law enforcement authorities, where the law requires it.',
      ], p: ['Other members cannot see your personal data in this app.'] },
      { h: '4. Transfer outside Malaysia', p: ['Some of our service providers store or process data outside Malaysia, for example in Singapore (database) and the United States (hosting and sign-in services). By agreeing to this notice you consent to this transfer. We choose providers that protect data with security safeguards such as encryption.'] },
      { h: '5. How we protect your data', ul: [
        'Passwords are stored by Clerk in hashed form, never in our database.',
        'All connections to the app and the database are encrypted (HTTPS / TLS).',
        'The database can only be reached from our server, never directly from the internet by members.',
        'Access is controlled by sign-in and role: members see only their own data, and only approved admins can see member records.',
        'Admin actions are recorded in an activity log.',
      ], p: ['No system is completely secure, but we take reasonable steps to protect your data from loss, misuse and unauthorised access. If a data breach is likely to cause you significant harm, we will notify the Personal Data Protection Commissioner and you, as the law requires.'] },
      { h: '5A. How long we keep it', p: ['We keep your personal data while you are a member and for up to 12 months after your membership ends, unless you ask us to delete it sooner. Financial records (such as payments) are kept for up to 7 years for accounting purposes. After that we delete or anonymise the data.'] },
      { h: '6. Your rights', ul: [
        'ask to see the personal data we hold about you (you can download it yourself from your Profile page);',
        'ask us to correct data that is wrong, incomplete or out of date;',
        'withdraw your consent, or ask us to limit how we use your data. This may mean we can no longer keep your membership;',
        'ask us to delete your data, subject to records we must keep by law; and',
        'complain to the Personal Data Protection Commissioner (PDPC) if you are not satisfied.',
      ], p: ['We will reply to your request within the time the law allows (21 days for access requests). Contact us using the details below.'] },
      { h: '7. Children and young people', p: ['If you are under 18, your parent or guardian must read this notice and agree to it on your behalf before you register.'] },
      { h: '8. Cookies and similar technology', p: ['We use only essential cookies and local storage: to keep you signed in (through Clerk), to remember your notification and install-prompt choices, and to deliver push notifications. We do not use advertising or tracking cookies.'] },
      { h: '9. Changes to this notice', p: [`We may update this notice. The latest version is always shown in the app with its date (currently ${UPDATED}). If a change needs your agreement, we will ask you to accept it again.`] },
      { h: '10. Contact us', p: [`${CLUB.name}. ${contactEn()}`] },
    ],
  },
  ms: {
    title: 'Notis Privasi',
    intro: `Notis ini menerangkan bagaimana ${CLUB.name} ("SSVC", "kelab", "kami") mengumpul dan menggunakan data peribadi anda melalui aplikasi web ini, selaras dengan Akta Perlindungan Data Peribadi 2010 Malaysia (PDPA). Notis ini disediakan dalam Bahasa Malaysia dan Bahasa Inggeris.`,
    sections: [
      { h: '1. Data peribadi yang kami kumpul', ul: [
        'Akaun: alamat e-mel anda. Kata laluan anda dikendalikan oleh penyedia log masuk kami (Clerk) sahaja. Kami tidak pernah melihat atau menyimpannya.',
        'Pendaftaran: nama penuh, nombor kad pengenalan (NRIC), tarikh lahir, jantina, dan nombor telefon / WhatsApp.',
        'Maklumat bola tampar: pengalaman bermain, posisi pilihan, pengalaman pertandingan, kelab atau pasukan lain, sebab menyertai, kesediaan untuk latihan dan pertandingan, serta persetujuan anda terhadap peraturan kelab.',
        'Keahlian dan pembayaran: nombor ahli, status dan tarikh keahlian, jumlah bayaran dan sama ada admin meluluskannya (serta admin yang meluluskan), yuran acara dan bayaran balik. Resit bayaran dihantar kepada admin melalui WhatsApp, di luar aplikasi ini. Kami tidak menyimpan butiran kad atau perbankan dalam talian.',
        'Acara: acara yang anda sertai, status senarai menunggu dan kehadiran.',
        'Notifikasi: mesej yang kami hantar kepada anda dan, jika anda mengaktifkan makluman, pengecam teknikal telefon atau pelayar anda supaya makluman dapat dihantar.',
        'Data teknikal: log pelayan biasa (seperti alamat IP dan jenis pelayar) yang disimpan oleh penyedia pengehosan dan log masuk kami untuk tujuan keselamatan.',
      ], p: ['Anda memberikan data ini secara sukarela. Jika anda tidak memberikan data yang diminta, kami tidak dapat mendaftarkan anda sebagai ahli.'] },
      { h: '2. Mengapa kami menggunakan data anda', ul: [
        'untuk mewujudkan dan menguruskan keahlian anda serta mengesahkan identiti anda, termasuk mengelakkan pendaftaran berganda;',
        'untuk menguruskan acara kelab: tempat, senarai menunggu, semakan bayaran dan bayaran balik, serta kehadiran;',
        'untuk menghantar notis kepada anda: kelulusan, peringatan bayaran, pembaharuan keahlian, serta pengumuman acara dan kelab;',
        'untuk menyimpan akaun kelab dan menyediakan laporan kewangan ringkas;',
        'untuk memastikan aplikasi selamat dan mencegah penyalahgunaan; dan',
        'untuk memenuhi kewajipan undang-undang kami.',
      ], p: ['Kami tidak menjual data peribadi anda dan tidak menggunakannya untuk pengiklanan.'] },
      { h: '3. Dengan siapa kami berkongsi', ul: [
        'Admin dan ahli jawatankuasa kelab, hanya setakat yang perlu untuk menguruskan kelab. Tindakan mereka dalam aplikasi direkodkan.',
        'Penyedia perkhidmatan yang memproses data untuk kami: Clerk (log masuk dan keselamatan akaun), Cloudflare (pengehosan), Neon (pangkalan data, dihoskan di Singapura), dan perkhidmatan notifikasi bagi pengeluar telefon atau pelayar anda (contohnya Google, Apple, Microsoft, Mozilla) untuk menghantar makluman.',
        'Penganjur acara atau pertandingan dan syarikat insurans, hanya jika perlu untuk anda menyertai sesuatu aktiviti dan dibenarkan oleh undang-undang.',
        'Pihak berkuasa kerajaan atau penguatkuasa undang-undang, jika dikehendaki oleh undang-undang.',
      ], p: ['Ahli lain tidak dapat melihat data peribadi anda dalam aplikasi ini.'] },
      { h: '4. Pemindahan ke luar Malaysia', p: ['Sesetengah penyedia perkhidmatan kami menyimpan atau memproses data di luar Malaysia, contohnya di Singapura (pangkalan data) dan Amerika Syarikat (pengehosan dan perkhidmatan log masuk). Dengan bersetuju kepada notis ini, anda memberi kebenaran untuk pemindahan tersebut. Kami memilih penyedia yang melindungi data dengan langkah keselamatan seperti penyulitan.'] },
      { h: '5. Cara kami melindungi data anda', ul: [
        'Kata laluan disimpan oleh Clerk dalam bentuk cincang (hashed), bukan dalam pangkalan data kami.',
        'Semua sambungan ke aplikasi dan pangkalan data disulitkan (HTTPS / TLS).',
        'Pangkalan data hanya boleh dicapai daripada pelayan kami, tidak terus daripada internet oleh ahli.',
        'Akses dikawal melalui log masuk dan peranan: ahli hanya melihat data sendiri, dan hanya admin yang diluluskan boleh melihat rekod ahli.',
        'Tindakan admin direkodkan dalam log aktiviti.',
      ], p: ['Tiada sistem yang selamat sepenuhnya, tetapi kami mengambil langkah munasabah untuk melindungi data anda daripada kehilangan, penyalahgunaan dan akses tanpa kebenaran. Jika pelanggaran data berkemungkinan menyebabkan kemudaratan ketara kepada anda, kami akan memaklumkan Pesuruhjaya Perlindungan Data Peribadi dan anda, seperti yang dikehendaki oleh undang-undang.'] },
      { h: '5A. Tempoh kami menyimpan data', p: ['Kami menyimpan data peribadi anda semasa anda menjadi ahli dan sehingga 12 bulan selepas keahlian tamat, melainkan anda meminta kami memadamkannya lebih awal. Rekod kewangan (seperti bayaran) disimpan sehingga 7 tahun untuk tujuan perakaunan. Selepas itu, data dipadam atau dinyahkenalkan.'] },
      { h: '6. Hak anda', ul: [
        'meminta untuk melihat data peribadi anda yang kami simpan (anda boleh memuat turunnya sendiri daripada halaman Profil);',
        'meminta kami membetulkan data yang salah, tidak lengkap atau tidak terkini;',
        'menarik balik persetujuan anda, atau meminta kami mengehadkan penggunaan data anda. Ini mungkin bermakna kami tidak dapat meneruskan keahlian anda;',
        'meminta kami memadamkan data anda, tertakluk kepada rekod yang mesti kami simpan mengikut undang-undang; dan',
        'membuat aduan kepada Pesuruhjaya Perlindungan Data Peribadi (PDPC) jika anda tidak berpuas hati.',
      ], p: ['Kami akan membalas permintaan anda dalam tempoh yang dibenarkan undang-undang (21 hari bagi permintaan akses). Hubungi kami menggunakan butiran di bawah.'] },
      { h: '7. Kanak-kanak dan remaja', p: ['Jika anda berumur di bawah 18 tahun, ibu bapa atau penjaga anda mesti membaca notis ini dan bersetuju bagi pihak anda sebelum anda mendaftar.'] },
      { h: '8. Kuki dan teknologi serupa', p: ['Kami hanya menggunakan kuki dan storan setempat yang perlu: untuk mengekalkan log masuk anda (melalui Clerk), mengingati pilihan notifikasi dan pemasangan aplikasi anda, serta menghantar notifikasi. Kami tidak menggunakan kuki pengiklanan atau penjejakan.'] },
      { h: '9. Perubahan kepada notis ini', p: [`Kami boleh mengemas kini notis ini. Versi terkini sentiasa dipaparkan dalam aplikasi bersama tarikhnya (kini ${UPDATED}). Jika perubahan memerlukan persetujuan anda, kami akan meminta anda bersetuju sekali lagi.`] },
      { h: '10. Hubungi kami', p: [`${CLUB.name}. ${contactMs()}`] },
    ],
  },
}

export const TERMS: Record<Lang, Doc> = {
  en: {
    title: 'Terms & Conditions',
    intro: `These terms apply when you use this web app and join ${CLUB.name} ("SSVC", "the club"). By creating an account or registering, you agree to them. If you are under 18, your parent or guardian must agree on your behalf.`,
    sections: [
      { h: '1. Your account', ul: [
        'Give true and complete information. Your NRIC number and details must be your own.',
        'You may have one account. Keep your password secret. You are responsible for what happens under your account. Tell the club admin at once if you think someone else has used it.',
      ] },
      { h: '2. Membership', ul: [
        'Membership is yearly. The fee is set by the club and shown in the app. It can change for future years.',
        'You become an active member after an admin has checked your payment and approved it. Your 12 months start from the day you paid.',
        'The admin may reject a payment or registration that cannot be verified. You can pay again and resubmit.',
        'To keep your membership, renew after it ends. Membership cannot be transferred to someone else.',
        'The membership fee is not refundable unless the club decides otherwise.',
      ] },
      { h: '3. Events', ul: [
        'Only active members can join events. Places are limited; when an event is full you join the waiting list in order.',
        'If you join an event with a fee, you must pay before the deadline shown (5PM the day before the event). If you do not pay in time, your place is given to the next person.',
        'If the club cancels an event or removes you, or you leave an event after paying, the admin will refund the event fee you paid.',
        'The club records attendance at events.',
      ] },
      { h: '4. Payments', ul: [
        'Pay using the bank details or QR shown in the app, then send your receipt to the admin on WhatsApp as instructed.',
        'A payment is only confirmed once an admin has checked it. Make sure you pay the correct amount to the correct account.',
      ] },
      { h: '5. Club rules and conduct', p: ['You agree to follow the club rules and to treat other members, coaches, admins and venue staff with respect. The club may suspend or end the membership of anyone who breaks the rules or behaves in a way that harms the club or others.'] },
      { h: '6. Health and safety', p: ['Volleyball is a physical sport and can cause injury. You confirm that you are fit to take part and that you take part at your own risk. To the extent the law allows, the club is not responsible for injury, loss or damage that happens while you take part in club activities. We recommend that you have your own insurance.'] },
      { h: '7. Using the app', ul: [
        'Do not misuse the app: do not try to access other people\'s data, break or overload the system, or give false information.',
        'You agree to receive club messages in the app, and as push alerts on your phone if you switch them on. You can turn alerts off at any time in your device settings.',
        'The app is provided "as is". We try to keep it available and accurate, but we do not promise that it will always be free of faults or interruptions.',
      ] },
      { h: '8. Your personal data', p: ['How we collect and use your personal data is explained in our Privacy Notice. By agreeing to these terms you also confirm that you have read it and consent to it.'] },
      { h: '9. Changes and ending', p: ['We may change these terms. We will ask you to accept the new version if the change needs your agreement. You may stop using the app and ask to end your membership at any time by contacting the club. The club may end access to the app for anyone who breaks these terms.'] },
      { h: '10. Governing law', p: ['These terms are governed by the laws of Malaysia.'] },
      { h: '11. Contact us', p: [`${CLUB.name}. ${contactEn()}`] },
    ],
  },
  ms: {
    title: 'Terma & Syarat',
    intro: `Terma ini terpakai apabila anda menggunakan aplikasi web ini dan menyertai ${CLUB.name} ("SSVC", "kelab"). Dengan membuat akaun atau mendaftar, anda bersetuju dengannya. Jika anda berumur di bawah 18 tahun, ibu bapa atau penjaga anda mesti bersetuju bagi pihak anda.`,
    sections: [
      { h: '1. Akaun anda', ul: [
        'Berikan maklumat yang benar dan lengkap. Nombor NRIC dan butiran anda mestilah milik anda sendiri.',
        'Anda boleh mempunyai satu akaun. Rahsiakan kata laluan anda. Anda bertanggungjawab atas apa-apa yang berlaku melalui akaun anda. Maklumkan admin kelab dengan segera jika anda rasa orang lain telah menggunakannya.',
      ] },
      { h: '2. Keahlian', ul: [
        'Keahlian adalah tahunan. Yuran ditetapkan oleh kelab dan dipaparkan dalam aplikasi. Yuran boleh berubah untuk tahun akan datang.',
        'Anda menjadi ahli aktif selepas admin menyemak dan meluluskan bayaran anda. 12 bulan keahlian anda bermula dari hari anda membayar.',
        'Admin boleh menolak bayaran atau pendaftaran yang tidak dapat disahkan. Anda boleh membayar semula dan menghantar semula.',
        'Untuk mengekalkan keahlian, perbaharui selepas ia tamat. Keahlian tidak boleh dipindahkan kepada orang lain.',
        'Yuran keahlian tidak boleh dikembalikan kecuali kelab memutuskan sebaliknya.',
      ] },
      { h: '3. Acara', ul: [
        'Hanya ahli aktif boleh menyertai acara. Tempat adalah terhad; apabila acara penuh, anda akan masuk senarai menunggu mengikut giliran.',
        'Jika anda menyertai acara berbayar, anda mesti membayar sebelum tarikh akhir yang dipaparkan (5PM sehari sebelum acara). Jika anda tidak membayar tepat pada masanya, tempat anda diberikan kepada orang seterusnya.',
        'Jika kelab membatalkan acara atau mengeluarkan anda, atau anda keluar daripada acara selepas membayar, admin akan memulangkan yuran acara yang anda bayar.',
        'Kelab merekodkan kehadiran pada acara.',
      ] },
      { h: '4. Pembayaran', ul: [
        'Bayar menggunakan butiran bank atau kod QR yang dipaparkan dalam aplikasi, kemudian hantar resit anda kepada admin melalui WhatsApp seperti yang diarahkan.',
        'Bayaran hanya disahkan selepas admin menyemaknya. Pastikan anda membayar jumlah yang betul ke akaun yang betul.',
      ] },
      { h: '5. Peraturan kelab dan tingkah laku', p: ['Anda bersetuju mematuhi peraturan kelab dan menghormati ahli lain, jurulatih, admin dan kakitangan tempat acara. Kelab boleh menggantung atau menamatkan keahlian sesiapa yang melanggar peraturan atau bertingkah laku sehingga memudaratkan kelab atau orang lain.'] },
      { h: '6. Kesihatan dan keselamatan', p: ['Bola tampar ialah sukan fizikal dan boleh menyebabkan kecederaan. Anda mengesahkan bahawa anda sihat untuk menyertai dan anda menyertai atas risiko sendiri. Setakat yang dibenarkan undang-undang, kelab tidak bertanggungjawab atas kecederaan, kehilangan atau kerosakan yang berlaku semasa anda menyertai aktiviti kelab. Kami mengesyorkan anda mempunyai insurans sendiri.'] },
      { h: '7. Menggunakan aplikasi', ul: [
        'Jangan menyalahgunakan aplikasi: jangan cuba mengakses data orang lain, merosakkan atau membebankan sistem, atau memberikan maklumat palsu.',
        'Anda bersetuju menerima mesej kelab dalam aplikasi, dan sebagai makluman tolak pada telefon anda jika anda mengaktifkannya. Anda boleh mematikan makluman pada bila-bila masa dalam tetapan peranti anda.',
        'Aplikasi disediakan "seadanya". Kami berusaha memastikannya tersedia dan tepat, tetapi kami tidak menjamin ia sentiasa bebas daripada kerosakan atau gangguan.',
      ] },
      { h: '8. Data peribadi anda', p: ['Cara kami mengumpul dan menggunakan data peribadi anda diterangkan dalam Notis Privasi kami. Dengan bersetuju kepada terma ini, anda juga mengesahkan bahawa anda telah membacanya dan memberi persetujuan kepadanya.'] },
      { h: '9. Perubahan dan penamatan', p: ['Kami boleh mengubah terma ini. Kami akan meminta anda menerima versi baharu jika perubahan itu memerlukan persetujuan anda. Anda boleh berhenti menggunakan aplikasi dan meminta keahlian anda ditamatkan pada bila-bila masa dengan menghubungi kelab. Kelab boleh menamatkan akses kepada aplikasi bagi sesiapa yang melanggar terma ini.'] },
      { h: '10. Undang-undang yang terpakai', p: ['Terma ini tertakluk kepada undang-undang Malaysia.'] },
      { h: '11. Hubungi kami', p: [`${CLUB.name}. ${contactMs()}`] },
    ],
  },
}

/** The wording next to every consent checkbox. */
export const CONSENT_TEXT: Record<Lang, string> = {
  en: 'I have read and agree to the Privacy Notice and the Terms & Conditions. I consent to SSVC collecting, using and storing my personal data (including my NRIC number) as described there, including on servers outside Malaysia. If I am under 18, my parent or guardian agrees on my behalf.',
  ms: 'Saya telah membaca dan bersetuju dengan Notis Privasi dan Terma & Syarat. Saya memberi kebenaran kepada SSVC untuk mengumpul, menggunakan dan menyimpan data peribadi saya (termasuk nombor NRIC) seperti yang diterangkan di sana, termasuk pada pelayar di luar Malaysia. Jika saya berumur di bawah 18 tahun, ibu bapa atau penjaga saya bersetuju bagi pihak saya.',
}
