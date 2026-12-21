export type SlideLayout =
  | 'cover'
  | 'two-videos'
  | 'pillars'
  | 'ai-stack'
  | 'prompts-visual'
  | 'prompts-audio'
  | 'impact'
  | 'proof-compare'
  | 'closing';

export interface SlideCardItem {
  num?: string;
  heading: string;
  body: string;
  accent: 'blue' | 'yellow' | 'red' | 'emerald' | 'slate';
}

export interface PromptBlock {
  label: string;
  tag: string;
  text: string;
  accent: 'blue' | 'red' | 'emerald' | 'yellow';
}

export interface PresentationSlide {
  id: string;
  indexLabel: string;
  section: string;
  layout: SlideLayout;
  title: string;
  subtitle: string;
  images: string[];
  cards?: SlideCardItem[];
  secondaryCards?: SlideCardItem[];
  prompts?: PromptBlock[];
  quote?: string;
  speakerNotes: string;
}

export const PRESENTATION_BRAND = {
  company: 'PT Tsingjian Technology Research Indonesia (PT TTRI)',
  division: 'Divisi Inspeksi QM-GP',
  event: 'Lomba Kreasi Publik PT TTRI',
  deckTitle: 'Inovasi Kreasi Publik Berbasis AI',
  logoUrl: '/assets/aistudio/IMG-20261217-WA0000_7cf7c7f2.jpg',
};

export const PRESENTATION_SLIDES: PresentationSlide[] = [
  {
    id: 'slide-01-cover',
    indexLabel: '01',
    section: 'Lomba Kreasi Publik · PT TTRI',
    layout: 'cover',
    title: 'Inovasi Kreasi Publik Berbasis AI',
    subtitle:
      'Mengubah Dokumen SOP & Aturan K3 Menjadi Dua Video Edukasi Kartun 3D Modern Divisi Inspeksi QM-GP',
    images: ['/src/assets/images/sk_intro_clean_1797749957354.jpg'],
    speakerNotes:
      'Selamat pagi dewan juri dan rekan-rekan PT TTRI. Hari ini Divisi Inspeksi QM-GP mempresentasikan karya inovasi bertema Kreasi Publik: mengubah pedoman kerja dan keselamatan yang awalnya berupa teks panjang menjadi dua video animasi kartun 3D modern dengan dukungan AI.',
  },
  {
    id: 'slide-02-videos',
    indexLabel: '02',
    section: 'Karya yang Dihasilkan',
    layout: 'two-videos',
    title: 'Dua Video Edukasi QM-GP PT TTRI',
    subtitle:
      'Satu identitas maskot ber-APD konsisten, narasi suara pemuda energik, dan subtitle dua bahasa (Indonesia + Mandarin).',
    images: [
      '/src/assets/images/ttri_mascot_stop_1797657656287.jpg',
      '/src/assets/images/sk_04_rack_slab_v4_1797753159661.jpg',
    ],
    cards: [
      {
        num: 'Video 1',
        heading: '10 Larangan Divisi Inspeksi QM-GP',
        body: '12 adegan lengkap (Intro, 10 Larangan, Penutup) dengan simulasi bahaya 3D bergerak dan karakter ber-APD tegas. Durasi penuh sekitar 3 menit.',
        accent: 'red',
      },
      {
        num: 'Video 2',
        heading: 'Shisa Kanko Stockpile & Area Gudang',
        body: '11 adegan penerapan metode Lihat · Tunjuk · Ucapkan dengan visual gudang modern, subtitle kalimat sinkron Indonesia–中文, dan rak penyangga baja aktual.',
        accent: 'emerald',
      },
    ],
    speakerNotes:
      'Kami menyusun dua video utama. Video pertama adalah 10 Larangan Divisi Inspeksi QM-GP berisi 12 adegan dengan peringatan visual 3D. Video kedua adalah Shisa Kanko area stockpile dan gudang berisi 11 adegan dengan metode Lihat, Tunjuk, dan Ucapkan yang memakai model penyangga baja sesuai kondisi lapangan.',
  },
  {
    id: 'slide-03-functions',
    indexLabel: '03',
    section: '01 · Fungsi AI',
    layout: 'pillars',
    title: 'Fungsi AI dalam Kreasi Publik Perusahaan',
    subtitle:
      'AI berperan sebagai mitra kreatif untuk menerjemahkan standar keselamatan pabrik menjadi media yang hidup dan mudah dipahami.',
    images: ['/src/assets/images/ttri_mascot_present_1797657655636.jpg'],
    cards: [
      {
        num: '01',
        heading: 'Penerjemah SOP ke Cerita Visual',
        body: 'Mengubah lembaran aturan dan tabel Shisa Kanko menjadi adegan kartun 3D modern yang ringan, jelas, dan cepat dicerna seluruh karyawan.',
        accent: 'blue',
      },
      {
        num: '02',
        heading: 'Produksi Cepat & Mandiri',
        body: 'Memungkinkan tim divisi membuat video edukasi HD secara mandiri tanpa menyewa studio syuting, kru kamera, maupun pengisi suara eksternal.',
        accent: 'yellow',
      },
      {
        num: '03',
        heading: 'Jembatan Komunikasi Dua Bahasa',
        body: 'Menyatukan narasi Bahasa Indonesia dan terjemahan Mandarin (中文) agar pesan keselamatan seragam dipahami seluruh tim lintas negara.',
        accent: 'emerald',
      },
      {
        num: '04',
        heading: 'Konsistensi Identitas Perusahaan',
        body: 'Menjaga seragam kerja, helm berlogo PT TTRI, dan detail peralatan aktual pabrik agar selalu akurat dan rapi di setiap adegan.',
        accent: 'red',
      },
    ],
    speakerNotes:
      'Ada empat fungsi utama AI dalam kreasi publik perusahaan kami: menerjemahkan dokumen SOP kaku menjadi cerita visual, mempercepat produksi secara mandiri, menjembatani komunikasi dua bahasa Indonesia dan Mandarin, serta menjaga konsistensi identitas maskot dan peralatan asli PT TTRI.',
  },
  {
    id: 'slide-04-stack',
    indexLabel: '04',
    section: '02 · AI & Support APK',
    layout: 'ai-stack',
    title: 'AI yang Digunakan & Support Aplikasi',
    subtitle:
      'Sinergi kecerdasan buatan dan aplikasi pendukung untuk menghasilkan video sosialisasi HD 1280×720 yang siap tayang.',
    images: [],
    cards: [
      {
        num: 'AI 1',
        heading: 'Google Gemini AI (Naskah & Bahasa)',
        body: 'Menyusun struktur adegan 10 Larangan & Shisa Kanko, merapikan dialog narator, serta menghasilkan terjemahan Mandarin (中文) yang alami.',
        accent: 'blue',
      },
      {
        num: 'AI 2',
        heading: 'Gemini TTS — Karakter Suara Puck',
        body: 'Membuat 23 file audio narasi suara pemuda Indonesia yang energik, ramah, dan artikulatif untuk kedua video lengkap.',
        accent: 'red',
      },
      {
        num: 'AI 3',
        heading: 'AI Image Generator (Visual Kartun 3D)',
        body: 'Merender maskot ber-APD PT TTRI, suasana gudang modern terang, dan model penyangga baja las biru sesuai foto aktual lapangan.',
        accent: 'yellow',
      },
    ],
    secondaryCards: [
      {
        num: 'APK 1',
        heading: 'PT TTRI QM-GP Video Studio (Web App)',
        body: 'Studio terpadu berbasis web untuk mengatur urutan adegan, mengedit naskah, memutar pratinjau, dan menyinkronkan subtitle per kalimat.',
        accent: 'emerald',
      },
      {
        num: 'APK 2',
        heading: 'Three.js / WebGL 3D Engine',
        body: 'Menjalankan simulasi 3D bergerak interaktif seperti gantry crane, truk melintas, area gerinda, dan penyangga slab baja.',
        accent: 'blue',
      },
      {
        num: 'APK 3',
        heading: 'HTML5 Canvas & FFmpeg',
        body: 'Merender frame HD 720p dan mengonversi rekaman menjadi file MP4 (H.264/AAC) siap putar di WhatsApp, TV pabrik, dan briefing pagi.',
        accent: 'slate',
      },
    ],
    speakerNotes:
      'Pada bagian alat pendukung, kami memadukan tiga layanan AI—Google Gemini untuk penyusunan naskah dan terjemahan, Gemini TTS suara Puck untuk 23 klip audio narasi, dan AI Image Generator untuk visual kartun 3D. Semuanya diolah dalam aplikasi web PT TTRI QM-GP Video Studio bersama Three.js, HTML5 Canvas, dan FFmpeg untuk ekspor MP4.',
  },
  {
    id: 'slide-05-prompts-visual',
    indexLabel: '05',
    section: '03 · Prompt yang Digunakan (1/2)',
    layout: 'prompts-visual',
    title: 'Prompt Visual Kartun 3D & Model Aktual',
    subtitle:
      'Kunci kualitas gambar terletak pada prompt yang spesifik mencakup pencahayaan modern, seragam APD, dan referensi foto asli.',
    images: [
      '/src/assets/images/ttri_mascot_inspect_1797657656493.jpg',
      '/src/assets/images/sk_05_rack_clear_v4_1797753160780.jpg',
    ],
    prompts: [
      {
        label: 'Prompt Maskot PT TTRI (Video 1 & 2)',
        tag: 'Visual Karakter',
        accent: 'blue',
        text: 'Karakter kartun 3D bergaya animasi modern seorang inspektor pria Indonesia PT TTRI, helm kuning berlogo TTRI, kacamata bening, kemeja dan celana krem berstrip reflektif perak, rompi merah berpita hijau stabilo, sarung tangan abu-abu, sepatu safety cokelat; ekspresi ramah dan gestur tegas K3.',
      },
      {
        label: 'Prompt Gudang Modern & Penyangga Aktual (Shisa Kanko 04–05)',
        tag: 'Referensi Foto Asli',
        accent: 'emerald',
        text: 'Gudang baja modern terang berlantai beton mengilap dengan garis keselamatan kuning dan jendela kaca tinggi. Rak penyangga baja las biru industri lengkap dengan dinding ujung bersekat kotak berjendela terbuka, rangka bawah bersekat, tiga penopang segitiga bertingkat, dan slab baja lebar duduk mendatar stabil. Tanpa teks atau stiker.',
      },
    ],
    speakerNotes:
      'Ini contoh prompt visual yang kami gunakan. Kami mendeskripsikan seragam APD PT TTRI secara konsisten agar karakter tidak berubah antaradegan. Untuk penyangga slab pada Shisa Kanko 04 dan 05, kami menyertakan foto asli pabrik agar struktur rak las biru dan jendela ujungnya benar-benar akurat.',
  },
  {
    id: 'slide-06-prompts-audio',
    indexLabel: '06',
    section: '03 · Prompt yang Digunakan (2/2)',
    layout: 'prompts-audio',
    title: 'Prompt Narasi Suara AI & Struktur Naskah',
    subtitle:
      'Gaya bicara diarahkan agar terdengar hidup seperti presenter K3 modern, ringkas, dan selaras dengan durasi adegan.',
    images: [
      '/src/assets/images/sk_01_stack_1797738059786.jpg',
      '/src/assets/images/sk_03_gantry_1797738061418.jpg',
    ],
    prompts: [
      {
        label: 'Prompt Gaya Suara Narator (Gemini TTS · Puck · id-ID)',
        tag: 'Audio Voiceover',
        accent: 'red',
        text: 'Narator seorang pemuda Indonesia berusia awal 20-an yang sangat energik, antusias, ramah, percaya diri, dan penuh semangat. Artikulasi sangat jernih, tempo lincah namun tetap tegas dan mudah diikuti seperti pembawa acara video edukasi K3 modern.',
      },
      {
        label: 'Prompt Adaptasi SOP ke Adegan Video',
        tag: 'Naskah & Subtitle',
        accent: 'yellow',
        text: 'Ubah daftar larangan dan SOP Divisi Inspeksi QM-GP PT TTRI menjadi struktur adegan video 16:9 bernada tegas dan edukatif. Lengkapi setiap adegan dengan judul singkat, kalimat inti layar, narasi suara 7–20 detik, serta terjemahan Mandarin (中文) selaras tanpa markdown atau emoji.',
      },
    ],
    speakerNotes:
      'Untuk audio, kami mengarahkan karakter suara Puck sebagai pemuda Indonesia yang energik, ramah, dan tegas agar karyawan betah menyimak dari awal hingga akhir. Sedangkan prompt naskah mengubah dokumen SOP mentah menjadi format adegan siap tayang lengkap dengan terjemahan Mandarin.',
  },
  {
    id: 'slide-07-impact',
    indexLabel: '07',
    section: '04 · Dampak Penggunaan AI',
    layout: 'impact',
    title: 'Dampak Nyata bagi Kreasi Publik PT TTRI',
    subtitle:
      'Perubahan cara menyampaikan pesan keselamatan dan mutu kerja dari dokumen pasif menjadi pengalaman visual yang berkesan.',
    images: ['/src/assets/images/sk_07_overhead_1797738124903.jpg'],
    cards: [
      {
        num: 'Dampak 1',
        heading: 'Pesan K3 Lebih Mudah Dipahami',
        body: 'Karyawan langsung melihat contoh nyata bahaya dan langkah aman lewat adegan kartun 3D, bukan sekadar membaca paragraf aturan panjang.',
        accent: 'emerald',
      },
      {
        num: 'Dampak 2',
        heading: 'Hemat Waktu & Biaya Produksi',
        body: '23 adegan lengkap dalam 2 video berhasil dibuat mandiri di internal divisi tanpa hambatan jadwal syuting di area produksi aktif.',
        accent: 'blue',
      },
      {
        num: 'Dampak 3',
        heading: 'Komunikasi Lintas Bahasa Selaras',
        body: 'Subtitle ganda Indonesia–中文 yang berganti otomatis mengikuti kalimat narator menyatukan pemahaman seluruh pekerja lokal dan tenaga ahli.',
        accent: 'yellow',
      },
      {
        num: 'Dampak 4',
        heading: 'Cepat Direvisi & Mudah Disebarkan',
        body: 'Bila SOP atau alat kerja berubah, naskah, audio, dan gambar bisa langsung diperbarui dan diekspor ulang ke MP4 untuk TV area maupun grup tim.',
        accent: 'red',
      },
    ],
    speakerNotes:
      'Dampak penggunaan AI ini langsung terasa: pesan K3 dan Shisa Kanko jauh lebih mudah diingat, produksi dua video penuh dapat dilakukan cepat tanpa mengganggu operasional pabrik, komunikasi Indonesia–Mandarin menjadi selaras, dan materi sangat mudah diperbarui bila aturan di lapangan berkembang.',
  },
  {
    id: 'slide-08-proof',
    indexLabel: '08',
    section: 'Akurasi Visual Lapangan',
    layout: 'proof-compare',
    title: 'Dari Foto Aktual Menjadi Visual Kartun Modern',
    subtitle:
      'AI diarahkan mengikuti kondisi asli peralatan PT TTRI agar video edukasi tetap relevan dan dipercaya karyawan lapangan.',
    images: [
      '/assets/aistudio/11_35ba1570.jpeg',
      '/src/assets/images/sk_04_rack_slab_v4_1797753159661.jpg',
    ],
    cards: [
      {
        num: 'Foto Asli',
        heading: 'Referensi Penyangga Aktual Gudang',
        body: 'Rangka bawah bersekat kotak, dinding ujung berjendela terbuka, dan tiga penopang segitiga biru menjadi dasar pembentukan visual.',
        accent: 'slate',
      },
      {
        num: 'Hasil AI',
        heading: 'Adegan Shisa Kanko Siap Sosialisasi',
        body: 'Lingkungan diubah bersih, terang, dan modern dengan maskot PT TTRI yang menunjuk posisi slab aman—akurat sekaligus menarik dilihat.',
        accent: 'blue',
      },
    ],
    speakerNotes:
      'Slide ini menunjukkan bukti nyata bahwa AI tidak bekerja asal-asalan. Dari foto penyangga baja asli di area produksi sebelah kiri, kami mengarahkan AI membangun ulang versi kartun 3D modern di sebelah kanan dengan struktur dan cara peletakan slab yang tetap akurat.',
  },
  {
    id: 'slide-09-closing',
    indexLabel: '09',
    section: '05 · Motivasi & Penutup',
    layout: 'closing',
    title: 'Bersama AI, Kita Wujudkan Budaya Kerja Aman',
    subtitle:
      'Terima kasih kepada PT TTRI dan seluruh tim Divisi Inspeksi QM-GP atas dukungan dan semangat berinovasi.',
    images: [
      '/src/assets/images/sk_closing_clean_1797738156621.jpg',
      '/src/assets/images/ttri_mascot_closing_1797657657716.jpg',
    ],
    quote:
      '“Teknologi AI hadir bukan untuk menggantikan manusia, tetapi memperkuat suara kita dalam menjaga keselamatan, kualitas, dan semangat kerja bersama.”',
    cards: [
      {
        num: '01',
        heading: 'Lihat · Tunjuk · Ucapkan',
        body: 'Jadikan Shisa Kanko kebiasaan harian sebelum memulai setiap pemeriksaan di area kerja.',
        accent: 'emerald',
      },
      {
        num: '02',
        heading: 'Terus Berkreasi & Belajar',
        body: 'Manfaatkan teknologi modern untuk menciptakan solusi kreatif yang bermanfaat bagi perusahaan.',
        accent: 'blue',
      },
      {
        num: '03',
        heading: 'Zero Accident',
        body: 'Target terbaik setiap hari adalah seluruh rekan kerja pulang ke rumah dengan selamat.',
        accent: 'yellow',
      },
    ],
    speakerNotes:
      'Sebagai penutup: teknologi AI bukan pengganti peran kita, melainkan alat bantu untuk memperluas dampak positif di lingkungan kerja. Mari terus biasakan Lihat, Tunjuk, Ucapkan, terus berinovasi bagi PT TTRI, dan utamakan Zero Accident setiap hari. Terima kasih atas perhatiannya!',
  },
];
