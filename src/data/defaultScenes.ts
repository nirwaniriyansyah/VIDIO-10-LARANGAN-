import type { PoseAsset, PoseKey, SceneItem, VoiceOption } from '../types/studio';

export const COMPANY_LOGO_URL = '/assets/aistudio/IMG-20261217-WA0000_7cf7c7f2.jpg';

export const POSE_ASSETS: Record<PoseKey, PoseAsset> = {
  intro: {
    key: 'intro',
    label: 'Sapaan Pembuka',
    imageUrl: '/src/assets/images/ttri_mascot_intro_1797657655214.jpg',
    textSide: 'left',
    isDarkBg: false,
  },
  stop: {
    key: 'stop',
    label: 'Isyarat STOP',
    imageUrl: '/src/assets/images/ttri_mascot_stop_1797657656287.jpg',
    textSide: 'left',
    isDarkBg: true,
  },
  present: {
    key: 'present',
    label: 'Presentasi Aturan',
    imageUrl: '/src/assets/images/ttri_mascot_present_1797657655636.jpg',
    textSide: 'right',
    isDarkBg: false,
  },
  inspect: {
    key: 'inspect',
    label: 'Inspeksi Mutu',
    imageUrl: '/src/assets/images/ttri_mascot_inspect_1797657656493.jpg',
    textSide: 'left',
    isDarkBg: false,
  },
  caution: {
    key: 'caution',
    label: 'Peringatan Tegas',
    imageUrl: '/src/assets/images/ttri_mascot_caution_1797657656661.jpg',
    textSide: 'right',
    isDarkBg: true,
  },
  closing: {
    key: 'closing',
    label: 'Komitmen Penutup',
    imageUrl: '/src/assets/images/ttri_mascot_closing_1797657657716.jpg',
    textSide: 'left',
    isDarkBg: false,
  },
};

export const VOICE_OPTIONS: VoiceOption[] = [
  {
    id: 'Puck',
    name: 'Puck — Pemuda Energik & Antusias',
    gender: 'Pria Muda',
    description: 'Suara pemuda penuh semangat, dinamis, dan akrab untuk sosialisasi tim.',
    stylePrompt:
      'Narator seorang pemuda Indonesia berusia awal 20-an yang sangat energik, antusias, ramah, percaya diri, dan penuh semangat. Artikulasi sangat jernih, tempo lincah namun tetap tegas dan mudah diikuti seperti pembawa acara video edukasi K3 modern.',
  },
  {
    id: 'Charon',
    name: 'Charon — Tegas & Berwibawa',
    gender: 'Pria',
    description: 'Ideal untuk sosialisasi K3 dan arahan kepatuhan divisi QM-GP.',
    stylePrompt:
      'Narator pria korporat Bahasa Indonesia yang tegas, berwibawa, jernih, tempo tenang dan stabil seperti video safety induction pabrik kelas dunia.',
  },
  {
    id: 'Kore',
    name: 'Kore — Jelas & Profesional',
    gender: 'Wanita',
    description: 'Intonasi lugas, modern, dan mudah dipahami seluruh karyawan.',
    stylePrompt:
      'Narator wanita korporat Bahasa Indonesia yang profesional, artikulasi sangat jernih, hangat namun tegas seperti presenter pelatihan perusahaan.',
  },
  {
    id: 'Fenrir',
    name: 'Fenrir — Dalam & Formal',
    gender: 'Pria',
    description: 'Karakter suara rendah dan serius untuk poin larangan kritis.',
    stylePrompt:
      'Narator pria suara dalam Bahasa Indonesia dengan wibawa formal, intonasi tegas dan meyakinkan untuk penekanan aturan keselamatan kerja.',
  },
  {
    id: 'Zephyr',
    name: 'Zephyr — Ramah & Edukatif',
    gender: 'Wanita',
    description: 'Cocok untuk orientasi karyawan baru dan briefing pagi.',
    stylePrompt:
      'Narator wanita Bahasa Indonesia yang ramah, artikulatif, edukatif, dan menyenangkan dengan tempo nyaman untuk sosialisasi tim.',
  },
];

export const DEFAULT_SCENES: SceneItem[] = [
  {
    id: 'intro',
    indexLabel: '00',
    kind: 'intro',
    kicker: 'PT TTRI · Divisi Inspeksi QM-GP (质量管理部)',
    title: 'Sepuluh Larangan Divisi Inspeksi QM-GP',
    shortRule: 'Tsingjian Technology Research Indonesia · Pedoman wajib keselamatan kerja Divisi Inspeksi QM-GP.',
    zhText: '钢坯检验科岗位十大禁令',
    subtitle: 'Selamat datang di sosialisasi resmi Sepuluh Larangan Divisi Inspeksi QM-GP PT TTRI.',
    zhSubtitle: '欢迎观看印尼PT TTRI公司QM-GP检验科岗位十大禁令安全宣导。',
    narration:
      'Halo rekan-rekan Divisi Inspeksi QM-GP, Tsingjian Technology Research Indonesia. Keselamatan kerja dan kualitas mutu adalah prioritas utama kita setiap hari. Mari kita simak bersama, pahami, dan patuhi secara disiplin Sepuluh Larangan Divisi Inspeksi QM-GP berikut ini di seluruh area kerja.',
    severity: 'info',
    pose: 'intro',
    iconKey: 'shield',
    defaultDurationSec: 18.49,
  },
  {
    id: 'rule-01',
    indexLabel: '01',
    kind: 'rule',
    kicker: 'Larangan 01 dari 10 · Divisi Inspeksi QM-GP',
    title: 'Dilarang Masuk Tanpa APD Sesuai SOP',
    shortRule: 'Karyawan yang tidak memakai APD kerja sesuai peraturan SOP dilarang memasuki area kerja.',
    zhText: '未按岗位规定穿戴劳动防护用品，禁止进入工作区域；',
    subtitle: 'Karyawan yang tidak memakai APD lengkap sesuai SOP dilarang memasuki area kerja.',
    zhSubtitle: '未按岗位规定穿戴劳动防护用品，禁止进入工作区域。',
    narration:
      'Larangan pertama Divisi Inspeksi QM-GP. Karyawan yang tidak memakai alat pelindung diri kerja sesuai peraturan SOP, dilarang memasuki area kerja. Sebelum melangkah masuk, pastikan helm safety berlogo, kacamata pelindung, seragam kerja krem bereflektor silver, rompi merah bereflektor hijau-silver, sarung tangan, dan sepatu safety terpasang lengkap dan benar.',
    severity: 'kritis',
    pose: 'stop',
    iconKey: 'shield',
    defaultDurationSec: 21.2,
  },
  {
    id: 'rule-02',
    indexLabel: '02',
    kind: 'rule',
    kicker: 'Larangan 02 dari 10 · Divisi Inspeksi QM-GP',
    title: 'Dilarang Naik ke Atas Kendaraan untuk Inspeksi',
    shortRule: 'Karyawan dilarang naik ke atas kendaraan untuk melakukan aktivitas inspeksi.',
    zhText: '禁止人员上车检验作业；',
    subtitle: 'Karyawan dilarang naik ke atas kendaraan untuk melakukan pekerjaan inspeksi.',
    zhSubtitle: '禁止人员上车检验作业。',
    narration:
      'Larangan kedua Divisi Inspeksi QM-GP. Karyawan dilarang naik ke atas kendaraan untuk melakukan inspeksi. Aktivitas di atas bak kendaraan memiliki risiko tinggi terpeleset maupun terjatuh. Selalu lakukan pemeriksaan dari posisi aman di permukaan tanah sesuai prosedur standar.',
    severity: 'tinggi',
    pose: 'present',
    iconKey: 'truck',
    defaultDurationSec: 16.39,
  },
  {
    id: 'rule-03',
    indexLabel: '03',
    kind: 'rule',
    kicker: 'Larangan 03 dari 10 · Divisi Inspeksi QM-GP',
    title: 'Dilarang di Bawah Crane Radius 5 Meter',
    shortRule: 'Karyawan dilarang bekerja di area jalur operasi crane ataupun berjalan di bawah crane yang sedang beroperasi (dalam jarak 5 meter).',
    zhText: '禁止人员在行车吊运区域（半径5米内）下方进行作业或行走；',
    subtitle: 'Dilarang bekerja atau berjalan di bawah crane yang beroperasi dalam radius 5 meter.',
    zhSubtitle: '禁止人员在行车吊运区域（半径5米内）下方进行作业或行走。',
    narration:
      'Larangan ketiga Divisi Inspeksi QM-GP. Karyawan dilarang bekerja di area jalur operasi crane ataupun berjalan di bawah crane yang sedang beroperasi, dalam jarak radius lima meter. Selalu perhatikan pergerakan beban gantung, dengarkan peringatan operator, dan segera menjauh ke zona aman.',
    severity: 'kritis',
    pose: 'caution',
    iconKey: 'crane',
    defaultDurationSec: 16.66,
  },
  {
    id: 'rule-04',
    indexLabel: '04',
    kind: 'rule',
    kicker: 'Larangan 04 dari 10 · Divisi Inspeksi QM-GP',
    title: 'Dilarang Beristirahat 1 Meter dari Jalur Crane',
    shortRule: 'Di daerah stockpile dilarang beristirahat atau berada dalam jarak 1 meter dari jalur crane.',
    zhText: '禁止在龙门吊门机轨道1米内休息或停留；',
    subtitle: 'Di daerah stockpile dilarang beristirahat atau berada dalam jarak 1 meter dari jalur crane.',
    zhSubtitle: '禁止在龙门吊门机轨道1米内休息或停留。',
    narration:
      'Larangan keempat Divisi Inspeksi QM-GP. Di daerah stockpile, dilarang beristirahat, duduk, atau berada dalam jarak satu meter dari rel jalur crane. Roda gantry crane dapat bergerak kapan saja tanpa disadari, sehingga pastikan Anda selalu berada di jalur aman dan beristirahat hanya di area resmi.',
    severity: 'tinggi',
    pose: 'stop',
    iconKey: 'ruler',
    defaultDurationSec: 18.63,
  },
  {
    id: 'rule-05',
    indexLabel: '05',
    kind: 'rule',
    kicker: 'Larangan 05 dari 10 · Divisi Inspeksi QM-GP',
    title: 'Dilarang Menyentuh atau Menginjak Billet Panas',
    shortRule: 'Dilarang menyentuh atau menginjak billet panas di area kerja dan penumpukan.',
    zhText: '禁止触摸高温板坯或在高温板坯上踩踏行走；',
    subtitle: 'Dilarang menyentuh atau menginjak billet panas di area kerja maupun stockpile.',
    zhSubtitle: '禁止触摸高温板坯或在高温板坯上踩踏行走。',
    narration:
      'Larangan kelima Divisi Inspeksi QM-GP. Dilarang keras menyentuh atau menginjak billet panas. Baja bersuhu tinggi tidak selalu tampak menyala merah, namun dapat menyebabkan luka bakar fatal dalam hitungan detik. Selalu verifikasi suhu material dan jaga jarak aman.',
    severity: 'kritis',
    pose: 'caution',
    iconKey: 'flame',
    defaultDurationSec: 16.32,
  },
  {
    id: 'rule-06',
    indexLabel: '06',
    kind: 'rule',
    kicker: 'Larangan 06 dari 10 · Divisi Inspeksi QM-GP',
    title: 'Dilarang Mendekati Tumpukan Baja Miring',
    shortRule: 'Dilarang mendekati susunan tumpukan baja yang miring atau tidak stabil.',
    zhText: '禁止靠近堆放倾斜的钢坯堆位；',
    subtitle: 'Dilarang mendekati susunan tumpukan baja yang miring atau rawan roboh.',
    zhSubtitle: '禁止靠近堆放倾斜的钢坯堆位。',
    narration:
      'Larangan keenam Divisi Inspeksi QM-GP. Dilarang mendekati susunan tumpukan baja yang miring. Tumpukan material berat yang tidak stabil berisiko tinggi runtuh dan menimpa pekerja. Jangan melakukan inspeksi di dekat tumpukan tersebut, pasang batas aman, dan segera laporkan kepada pengawas lapangan.',
    severity: 'kritis',
    pose: 'present',
    iconKey: 'alert',
    defaultDurationSec: 16.49,
  },
  {
    id: 'rule-07',
    indexLabel: '07',
    kind: 'rule',
    kicker: 'Larangan 07 dari 10 · Divisi Inspeksi QM-GP',
    title: 'Batas Tumpukan Inspeksi Billet Papan & Balok',
    shortRule: 'Dilarang inspeksi billet papan di atas tumpukan/billet; billet balok dilarang jika melebihi 4 susun (180×180) dan 5 susun (150×150).',
    zhText: '禁止在堆位上进行板坯检验作业，方坯180*180超4层、150*150超5层禁止上堆位检验作业；',
    subtitle: 'Billet balok maks. 4 susun (180×180) & 5 susun (150×150); larangan inspeksi billet papan di atas tumpukan.',
    zhSubtitle: '禁止在堆位上进行板坯检验作业，方坯180*180超4层、150*150超5层禁止上堆位检验作业。',
    narration:
      'Larangan ketujuh Divisi Inspeksi QM-GP. Dilarang melakukan inspeksi billet papan di atas tumpukan maupun di atas billet. Selain itu, dilarang melakukan inspeksi billet balok apabila tumpukan sudah melebihi empat susun untuk ukuran seratus delapan puluh kali seratus delapan puluh, dan lima susun untuk ukuran seratus lima puluh kali seratus lima puluh. Patuhi batas ketinggian demi mencegah bahaya jatuh.',
    severity: 'tinggi',
    pose: 'inspect',
    iconKey: 'layers',
    defaultDurationSec: 21.63,
  },
  {
    id: 'rule-08',
    indexLabel: '08',
    kind: 'rule',
    kicker: 'Larangan 08 dari 10 · Divisi Inspeksi QM-GP',
    title: 'Jauhi Arah Percikan Gurinda Lebih dari 3 Meter',
    shortRule: 'Dilarang mendekati area sudut mata pengerindaan tepat di depan arah percikan terak; jaga jarak aman lebih dari 3 meter dari mesin gurinda.',
    zhText: '禁止靠近正在修磨作业的角磨机修磨渣飞溅方向正前方，并远离角磨机3米以上安全距离；',
    subtitle: 'Jangan berada di depan percikan terak gurinda; jaga jarak aman lebih dari 3 meter.',
    zhSubtitle: '禁止靠近角磨机修磨渣飞溅正前方，并远离角磨机3米以上安全距离。',
    narration:
      'Larangan kedelapan Divisi Inspeksi QM-GP. Dilarang mendekati area sudut mata pengerindaan, tepat di depan arah percikan terak pengerindaan. Percikan api dan serpihan logam melesat cepat serta dapat mencederai mata maupun kulit. Pastikan Anda selalu menjauhi mesin gurinda pada jarak aman lebih dari tiga meter.',
    severity: 'kritis',
    pose: 'stop',
    iconKey: 'spark',
    defaultDurationSec: 18.96,
  },
  {
    id: 'rule-09',
    indexLabel: '09',
    kind: 'rule',
    kicker: 'Larangan 09 dari 10 · Divisi Inspeksi QM-GP',
    title: 'Dilarang di Area Titik Buta Kendaraan Mundur',
    shortRule: 'Dilarang bekerja di area titik buta (blind spot) pada kendaraan yang sedang mundur.',
    zhText: '禁止在倒运车辆视野盲区内作业；',
    subtitle: 'Dilarang bekerja di area titik buta pada kendaraan yang sedang mundur.',
    zhSubtitle: '禁止在倒运车辆视野盲区内作业。',
    narration:
      'Larangan kesembilan Divisi Inspeksi QM-GP. Dilarang bekerja di area titik buta pada kendaraan yang sedang mundur. Pengemudi alat berat dan truk angkut tidak dapat melihat posisi Anda di balik bodi kendaraan. Selalu jaga jarak, waspadai alarm mundur, dan lakukan kontak mata dengan operator sebelum melintas.',
    severity: 'kritis',
    pose: 'caution',
    iconKey: 'eye-off',
    defaultDurationSec: 17.53,
  },
  {
    id: 'rule-10',
    indexLabel: '10',
    kind: 'rule',
    kicker: 'Larangan 10 dari 10 · Divisi Inspeksi QM-GP',
    title: 'Billet Bulat Tanpa Pengganjal & Menginjak Billet',
    shortRule: 'Dilarang mendekati posisi penumpukan billet bulat di mana pengganjal tidak dipasang, serta dilarang menginjak billet bulat saat inspeksi.',
    zhText: '禁止靠近未卡防滚动塞的圆坯堆位，禁止踩踏圆坯检验；',
    subtitle: 'Dilarang mendekati tumpukan billet bulat tanpa pengganjal dan dilarang menginjaknya saat inspeksi.',
    zhSubtitle: '禁止靠近未卡防滚动塞的圆坯堆位，禁止踩踏圆坯检验。',
    narration:
      'Larangan kesepuluh Divisi Inspeksi QM-GP. Dilarang mendekati posisi penumpukan billet bulat apabila pengganjal anti-gulir tidak dipasang, serta dilarang menginjak billet bulat saat melakukan inspeksi. Material berbentuk silinder sangat mudah bergulir dan berisiko menyebabkan cedera berat maupun terjepit.',
    severity: 'kritis',
    pose: 'inspect',
    iconKey: 'circle-stop',
    defaultDurationSec: 16.41,
  },
  {
    id: 'closing',
    indexLabel: '11',
    kind: 'closing',
    kicker: 'Komitmen Bersama · Divisi Inspeksi QM-GP',
    title: 'Utamakan Keselamatan Divisi Inspeksi QM-GP',
    shortRule: 'Patuhi Sepuluh Larangan Divisi Inspeksi QM-GP setiap saat untuk melindungi diri sendiri, rekan kerja, dan mutu produksi.',
    zhText: '安全生产 · 质量第一',
    subtitle: 'Terima kasih telah mematuhi Sepuluh Larangan Divisi Inspeksi QM-GP PT TTRI.',
    zhSubtitle: '感谢您严格遵守印尼PT TTRI公司QM-GP检验科岗位十大禁令。',
    narration:
      'Itulah Sepuluh Larangan wajib Divisi Inspeksi QM-GP, Tsingjian Technology Research Indonesia. Ingat, kepatuhan pada setiap aturan bukan sekadar kewajiban kerja, melainkan wujud tanggung jawab demi keselamatan diri sendiri, rekan kerja, dan keluarga tercinta yang menunggu di rumah. Mari bekerja aman, disiplin, dan bermutu bersama PT TTRI!',
    severity: 'info',
    pose: 'closing',
    iconKey: 'check',
    defaultDurationSec: 18.47,
  },
];

export function hashNarration(text: string, voiceId: string): string {
  const input = `${voiceId}::${text.trim()}`;
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    hash = (hash * 31 + input.charCodeAt(i)) | 0;
  }
  return String(hash);
}
