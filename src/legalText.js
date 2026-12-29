// Terms and Conditions and the Privacy Notice, as shown by LegalModal.
// A block is a paragraph (string) or a list ({ ul }); a list item is text, or [bold lead-in, text].
export const TERMS = {
  title: "Terms and Conditions",
  date: "Last updated 1 January 2027",
  sections: [
    ["1. Agreeing to these terms", [
      "By using ClaudeBorne eLogbook (“the app”), you agree to these terms. This applies whether you use it with or without an account. If you do not agree, do not use the app.",
      "“We” and “us” mean ClaudeBorne, the developer of the app.",
      "Where these terms give a list or examples, they include, but are not limited to, what is named. A situation we have not mentioned does not make us responsible for it.",
    ]],
    ["2. What the app is", [
      "The app is a tool to help pilots record flights and see totals, recency and limits. It is a personal aid only.",
      { ul: [
        "It is not approved or endorsed by the Civil Aviation Authority of Malaysia (CAAM) or any other authority.",
        "It does not replace your official records, your operator’s systems or your own judgement.",
        "It is not for flight planning or navigation. Do not rely on its maps or airport data for either.",
      ] },
    ]],
    ["3. Your responsibility", [
      "You alone are responsible for your flying records and for staying legal to fly. This includes, but is not limited to:",
      { ul: [
        "recording your flights and hours correctly and on time;",
        "keeping your licence, ratings, medical and recency valid;",
        "staying within flight time, duty and rest limits, including those in CAD 1901, CAD 6 Part 1, MCAR 2016 Regulations 69 and 74, the laws and aviation rules of your home country, and your operator’s rules;",
        "checking every figure and exported file before you rely on it or give it to anyone.",
      ] },
      "If the app and an official source disagree, the official source is right.",
    ]],
    ["4. Accuracy", [
      "We take care to make the app accurate, but cannot promise that it is free of errors or up to date. Its limit and recency figures follow only the Malaysian rules named above. Reasons to check its figures include, but are not limited to:",
      { ul: [
        "Calculations depend on what you enter. Imported or linked data can be wrong or incomplete.",
        "Rules change, and the app may not reflect a change straight away.",
        "A warning, or the lack of one, is not proof that you are within a limit.",
      ] },
      "If you find an error, please tell us through Feedback in the app.",
    ]],
    ["5. Your data and backups", [
      "Your flight records belong to you. You must keep your own backups. How we handle personal data is explained in our Privacy Notice.",
      { ul: [
        ["Without an account:", "your records are saved only on your device. We have no copy and cannot recover them. Your browser or device may delete them, and they are lost if you clear the app’s data or lose the device."],
        ["With an account:", "you can sync your records to cloud storage. Sync can fail, so keep a backup as well."],
        ["Your account:", "keep your sign-in details private. You are responsible for what is done with your account."],
        ["Deleting your account:", "this removes your logbook and profile from our cloud storage. Feedback you sent is kept, and a copy may still show your email address."],
      ] },
    ]],
    ["6. Using the app", [
      { ul: [
        ["Outside services:", "sign-in, cloud storage, feedback and maps rely on services run by others, including, but not limited to, Google and map providers. Their own terms apply, and we are not responsible for their failures."],
        ["Account features:", "some features need an account."],
        ["Availability:", "we may change, pause or remove features, or close the app. Where we reasonably can, we will give you notice so you can export your records."],
        ["Fair use:", "do not misuse the app. Misuse includes, but is not limited to, breaking the law with it, trying to access other people’s data, and interfering with how it works. We may suspend or close an account that does."],
        ["Ownership:", "the app, its design and its code belong to us. Do not copy or resell them without our written permission."],
      ] },
    ]],
    ["7. Updates and unofficial copies", [
      "The only official app is the one at claudeborne.my.",
      { ul: [
        ["Keep it updated:", "when an update is available, you must install it before you continue to use the app."],
        ["Latest version only:", "we support only the latest official version. All older versions are unsupported."],
        ["Unofficial copies:", "any app, APK, website or copy that does not come from claudeborne.my is unauthorised. This includes, but is not limited to, modified versions."],
      ] },
      "If you use an unsupported version or an unauthorised copy, you do so entirely at your own risk. As far as the law allows, we are not responsible at all for any loss or harm that results. These terms still apply to you, including the limits on our liability.",
    ]],
    ["8. Our liability", [
      "The app is provided as it is, and you use it at your own risk. As far as the law allows, we are not liable for any loss or harm from using the app or being unable to use it. This includes, but is not limited to:",
      { ul: [
        "wrong, missing or lost records or calculations;",
        "breaking a flight time, duty, rest or recency requirement;",
        "action against your licence or your job;",
        "lost income, lost data or other indirect loss.",
      ] },
      "If we are found liable anyway, the most we will pay you is RM100.",
      "Nothing in these terms removes a right, or limits a liability, that the law does not allow to be removed or limited.",
    ]],
    ["9. Changes, law and contact", [
      "These terms are subject to change from time to time. The app will show the latest version and its date. If you keep using the app after a change, you accept it.",
      "If any part of these terms cannot be enforced, the rest still applies.",
      "Your use of the app is subject to all laws of Malaysia and to the laws of your home country. You must follow both. If they conflict over what these terms mean, Malaysian law decides, unless your home law does not allow that. The courts of Malaysia decide any dispute.",
      "Questions: use Send feedback in Settings, under About. If you want a reply, include your email address.",
    ]],
  ],
};

export const PRIVACY = {
  en: {
    title: "Privacy Notice",
    date: "Last updated 1 January 2027",
    intro: "This notice says what personal data ClaudeBorne eLogbook (“the app”) handles and why. It applies with or without an account. “We” means ClaudeBorne, the developer of the app. To contact us, use Send feedback in Settings, under About.",
    sections: [
      ["1. What we handle", [
        "This includes, but is not limited to:",
        { ul: [
          ["Account details:", "your email address, name and sign-in details."],
          ["Profile details you choose to add:", "date of birth, staff ID, licence number and type, airline, rank and home base."],
          ["Logbook records:", "flights, times, aircraft, remarks and the names of crew you enter."],
          ["Settings and links:", "your preferences and your Duty Log link code."],
          ["Feedback:", "what you send us, the app version and, if signed in, your email address and account ID."],
          ["Technical data:", "your IP address and similar details that our hosting, cloud and map providers receive when the app connects to them."],
        ] },
        "Without an account, your logbook, profile and settings stay on your device. We do not receive them. Feedback and technical data still leave your device.",
        "The app has no advertising and no usage tracking.",
      ]],
      ["2. Where it comes from", [
        "From you, from the files you import, from Google if you sign in with Google, and from Duty Log if you link it.",
        "If you enter details about other people, such as crew names, make sure you are allowed to.",
      ]],
      ["3. Why we use it", [
        "To run the app, sign you in, store and sync your records, show maps, answer your feedback, fix problems, keep the app secure and meet our legal duties. We do not sell your data.",
      ]],
      ["4. Do you have to give it?", [
        { ul: [
          "You can use the app without an account and give us no details.",
          "An account needs an email address. Without one, you cannot have an account or cloud sync.",
          "Profile details are optional. Without them, parts of the app header and your exported logbook are blank.",
          "Feedback is optional.",
        ] },
      ]],
      ["5. Who receives it", [
        "We share it only with providers that help run the app, and where the law requires. These include, but are not limited to:",
        { ul: [
          "Google (sign-in, cloud storage and the feedback form);",
          "our website hosting provider;",
          "map providers;",
          "the Duty Log service, if you link it.",
        ] },
      ]],
      ["6. Storage and keeping", [
        "These providers may store or process data outside Malaysia. We take reasonable steps to protect your data, but no system is perfectly secure.",
        "We keep account data until you delete your account. Deleting it removes your logbook and profile from our cloud storage. Feedback is kept. We try to remove your email address from it, but a copy may still show it. Data on your device stays until you or your browser remove it.",
      ]],
      ["7. Your rights and choices", [
        "You may ask to see or correct your data, withdraw your consent, limit how we use it, or ask a question or complain. Use Send feedback in Settings, under About, and include your email address so we can reply.",
        "You can also limit what we handle by using the app without an account, leaving optional details blank, not linking Duty Log, or deleting your account in Settings.",
      ]],
      ["8. Changes and language", [
        "This notice is subject to change from time to time. The app will show the latest version and its date. It is available in English and Bahasa Malaysia. If they differ, the English version applies.",
      ]],
    ],
  },
  ms: {
    title: "Notis Privasi",
    date: "Kemas kini terakhir 1 Januari 2027",
    intro: "Notis ini menerangkan data peribadi yang dikendalikan oleh ClaudeBorne eLogbook (“aplikasi”) dan sebabnya. Ia terpakai sama ada anda menggunakan akaun atau tidak. “Kami” bermaksud ClaudeBorne, pembangun aplikasi. Untuk menghubungi kami, gunakan Send feedback dalam Tetapan, di bahagian About.",
    sections: [
      ["1. Data yang kami kendalikan", [
        "Ini termasuk, tetapi tidak terhad kepada:",
        { ul: [
          ["Butiran akaun:", "alamat e-mel, nama dan butiran log masuk anda."],
          ["Butiran profil yang anda pilih untuk isi:", "tarikh lahir, ID kakitangan, nombor dan jenis lesen, syarikat penerbangan, pangkat dan pangkalan."],
          ["Rekod buku log:", "penerbangan, masa, pesawat, catatan dan nama anak kapal yang anda masukkan."],
          ["Tetapan dan pautan:", "pilihan anda dan kod pautan Duty Log anda."],
          ["Maklum balas:", "apa yang anda hantar kepada kami, versi aplikasi dan, jika anda log masuk, alamat e-mel serta ID akaun anda."],
          ["Data teknikal:", "alamat IP anda dan butiran seumpamanya yang diterima oleh penyedia pengehosan, awan dan peta kami apabila aplikasi berhubung dengan mereka."],
        ] },
        "Tanpa akaun, buku log, profil dan tetapan anda kekal pada peranti anda. Kami tidak menerimanya. Maklum balas dan data teknikal tetap dihantar keluar daripada peranti anda.",
        "Aplikasi ini tiada pengiklanan dan tiada penjejakan penggunaan.",
      ]],
      ["2. Sumber data", [
        "Daripada anda, daripada fail yang anda import, daripada Google jika anda log masuk dengan Google, dan daripada Duty Log jika anda memautkannya.",
        "Jika anda memasukkan butiran orang lain, seperti nama anak kapal, pastikan anda dibenarkan berbuat demikian.",
      ]],
      ["3. Tujuan kami menggunakannya", [
        "Untuk menjalankan aplikasi, melog masuk anda, menyimpan dan menyegerakkan rekod anda, memaparkan peta, menjawab maklum balas anda, membaiki masalah, menjaga keselamatan aplikasi dan memenuhi kewajipan undang-undang kami. Kami tidak menjual data anda.",
      ]],
      ["4. Adakah anda wajib memberikannya?", [
        { ul: [
          "Anda boleh menggunakan aplikasi tanpa akaun dan tanpa memberikan sebarang butiran kepada kami.",
          "Akaun memerlukan alamat e-mel. Tanpanya, anda tidak boleh mempunyai akaun atau penyegerakan awan.",
          "Butiran profil adalah pilihan. Tanpanya, sebahagian kepala aplikasi dan buku log yang dieksport akan kosong.",
          "Maklum balas adalah pilihan.",
        ] },
      ]],
      ["5. Pihak yang menerimanya", [
        "Kami berkongsi data hanya dengan penyedia yang membantu menjalankan aplikasi, dan apabila dikehendaki oleh undang-undang. Mereka termasuk, tetapi tidak terhad kepada:",
        { ul: [
          "Google (log masuk, storan awan dan borang maklum balas);",
          "penyedia pengehosan laman web kami;",
          "penyedia peta;",
          "perkhidmatan Duty Log, jika anda memautkannya.",
        ] },
      ]],
      ["6. Penyimpanan", [
        "Penyedia ini mungkin menyimpan atau memproses data di luar Malaysia. Kami mengambil langkah yang munasabah untuk melindungi data anda, tetapi tiada sistem yang selamat sepenuhnya.",
        "Kami menyimpan data akaun sehingga anda memadam akaun anda. Pemadaman akaun membuang buku log dan profil anda daripada storan awan kami. Maklum balas disimpan. Kami cuba membuang alamat e-mel anda daripadanya, tetapi salinannya mungkin masih menunjukkannya. Data pada peranti anda kekal sehingga anda atau pelayar anda membuangnya.",
      ]],
      ["7. Hak dan pilihan anda", [
        "Anda boleh meminta untuk melihat atau membetulkan data anda, menarik balik persetujuan anda, mengehadkan cara kami menggunakannya, atau bertanya soalan atau membuat aduan. Gunakan Send feedback dalam Tetapan, di bahagian About, dan sertakan alamat e-mel anda supaya kami boleh membalas.",
        "Anda juga boleh mengehadkan data yang kami kendalikan dengan menggunakan aplikasi tanpa akaun, membiarkan butiran pilihan kosong, tidak memautkan Duty Log, atau memadam akaun anda dalam Tetapan.",
      ]],
      ["8. Perubahan dan bahasa", [
        "Notis ini tertakluk kepada perubahan dari semasa ke semasa. Aplikasi akan memaparkan versi terkini berserta tarikhnya. Notis ini disediakan dalam Bahasa Inggeris dan Bahasa Malaysia. Jika terdapat perbezaan, versi Bahasa Inggeris terpakai.",
      ]],
    ],
  },
};
