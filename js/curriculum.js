/* =====================================================================
 * SpeakLive — 초·중·고 수준별 일상 화상 영어 커리큘럼 & 튜터 데이터
 * ===================================================================== */

window.SPEAKLIVE_TUTORS = [
  {
    id: 'emma',
    name: 'Emma',
    country: '미국 · 캘리포니아 (US)',
    lang: 'en-US',
    recommendedLevel: 'elementary',
    defaultRate: 0.85,
    pitch: 1.08,
    accentBg: 'linear-gradient(135deg, #38bdf8, #2563eb)',
    emoji: '👩‍🏫',
    avatar: 'assets/tutor-emma.jpg',
    bio: '초급(초등) 미국 영어 전문 · 천천히 밝은 목소리로 칭찬하며 이끌어줘요',
    hair: '#6b3e26',
    shirt: '#2563eb',
    skin: '#f9d5b8'
  },
  {
    id: 'liam',
    name: 'Liam',
    country: '미국 · 뉴욕 (US)',
    lang: 'en-US',
    recommendedLevel: 'middle',
    defaultRate: 0.98,
    pitch: 0.96,
    accentBg: 'linear-gradient(135deg, #34d399, #059669)',
    emoji: '👨‍🏫',
    avatar: 'assets/tutor-liam.jpg',
    bio: '중급(중등) 미국 영어 전문 · 실생활 패턴과 자연스러운 미국식 발음',
    hair: '#2c1e16',
    shirt: '#0f766e',
    skin: '#f2c7a5'
  },
  {
    id: 'sophia',
    name: 'Sophia',
    country: '미국 · 시애틀 (US)',
    lang: 'en-US',
    recommendedLevel: 'high',
    defaultRate: 1.08,
    pitch: 1.02,
    accentBg: 'linear-gradient(135deg, #a78bfa, #6d28d9)',
    emoji: '👩‍💼',
    avatar: 'assets/tutor-sophia.jpg',
    bio: '고급(고등) 미국 영어 전문 · 원어민다운 미국식 고급 표현으로 교정해줘요',
    hair: '#1e1b2e',
    shirt: '#6d28d9',
    skin: '#f5cfa8'
  }
];

window.SPEAKLIVE_LEVELS = {
  elementary: {
    id: 'elementary',
    label: '초등 수준',
    emoji: '🌱',
    defaultSpeed: 0.85,
    topics: [
      {
        id: 'elem-intro',
        icon: '👋',
        title: '자기소개와 첫인사',
        enTitle: 'Self-Introduction & Greetings',
        desc: '이름, 나이, 좋아하는 색깔과 취미 말하기',
        keyExpressions: [
          { en: 'Nice to meet you!', ko: '만나서 반가워요!' },
          { en: 'My name is ... and I am ... years old.', ko: '제 이름은 ...이고 ...살이에요.' },
          { en: 'My favorite hobby is ...', ko: '제가 가장 좋아하는 취미는 ...예요.' }
        ],
        turns: [
          {
            tutorEn: "Hello! Welcome to SpeakLive! I'm so happy to see you. What is your name?",
            tutorKo: "안녕! SpeakLive에 온 걸 환영해! 만나서 정말 반가워. 네 이름이 뭐니?",
            hints: [
              { en: "Hi! My name is Minjun. Nice to meet you!", ko: "안녕! 내 이름은 민준이야. 만나서 반가워!" },
              { en: "Hello! I'm Seo-yeon. Glad to meet you.", ko: "안녕하세요! 저는 서연이에요. 만나서 반가워요." },
              { en: "Hi there! You can call me Jin.", ko: "안녕! 나를 진이라고 불러줘." }
            ]
          },
          {
            tutorEn: "What a great name! How are you feeling today?",
            tutorKo: "정말 멋진 이름이네! 오늘 기분은 어때?",
            hints: [
              { en: "I'm great! Thank you. How about you?", ko: "아주 좋아요! 고마워요. 선생님은요?" },
              { en: "I feel happy today because the weather is nice.", ko: "날씨가 좋아서 오늘 기분이 행복해요." },
              { en: "I'm a little tired, but excited to speak English!", ko: "조금 피곤하지만 영어 말하기가 기대돼요!" }
            ]
          },
          {
            tutorEn: "I'm doing wonderful too! What do you like to do after school?",
            tutorKo: "나도 아주 좋아! 학교 끝나고는 보통 뭐 하는 걸 좋아해?",
            hints: [
              { en: "I like playing soccer with my friends.", ko: "친구들이랑 축구하는 걸 좋아해요." },
              { en: "I love drawing pictures and watching cartoons.", ko: "그림 그리기랑 만화 보는 걸 좋아해요." },
              { en: "I usually play games or read comic books.", ko: "보통 게임을 하거나 만화책을 읽어요." }
            ]
          },
          {
            tutorEn: "That sounds super fun! What is your favorite food?",
            tutorKo: "정말 재미있겠다! 가장 좋아하는 음식은 뭐야?",
            hints: [
              { en: "My favorite food is pizza and fried chicken!", ko: "내가 제일 좋아하는 음식은 피자랑 치킨이야!" },
              { en: "I really love tteokbokki and ice cream.", ko: "떡볶이랑 아이스크림을 정말 좋아해요." },
              { en: "I like pasta because it is delicious.", ko: "맛있어서 파스타를 좋아해요." }
            ]
          },
          {
            tutorEn: "Yummy! I love that too. Do you have any pets at home?",
            tutorKo: "맛있겠다! 나도 그거 좋아해. 집에 반려동물 키우고 있어?",
            hints: [
              { en: "Yes, I have a cute puppy at home!", ko: "네, 집에 귀여운 강아지가 있어요!" },
              { en: "No, I don't have a pet, but I want a cat.", ko: "아니요, 없지만 고양이를 키우고 싶어요." },
              { en: "I have a small hamster. It is very fast.", ko: "작은 햄스터가 있어요. 아주 빨라요." }
            ]
          },
          {
            tutorEn: "Awesome job today! You spoke English so clearly. See you next time!",
            tutorKo: "오늘 정말 잘했어! 영어를 아주 또박또박 잘 말했어. 다음에 또 만나자!",
            hints: [
              { en: "Thank you so much! See you next time!", ko: "정말 고마워요! 다음에 또 만나요!" },
              { en: "It was fun! Bye bye!", ko: "재미있었어요! 안녕히 계세요!" }
            ]
          }
        ]
      },
      {
        id: 'elem-food',
        icon: '🍔',
        title: '음식점에서 주문하기',
        enTitle: 'Ordering Yummy Food',
        desc: '햄버거, 음료수, 디저트를 영어로 직접 주문하기',
        keyExpressions: [
          { en: 'Can I have a ..., please?', ko: '... 하나 주시겠어요?' },
          { en: 'For here, please. / To go, please.', ko: '먹고 갈게요. / 포장해 주세요.' },
          { en: 'How much is it?', ko: '얼마인가요?' }
        ],
        turns: [
          {
            tutorEn: "Welcome to Happy Burger! May I take your order?",
            tutorKo: "해피 버거에 오신 걸 환영해요! 주문하시겠어요?",
            hints: [
              { en: "Yes, please! Can I have a cheeseburger?", ko: "네! 치즈버거 하나 주시겠어요?" },
              { en: "I would like a chicken burger and french fries.", ko: "치킨버거랑 감자튀김 주세요." },
              { en: "Can I order a pizza slice, please?", ko: "피자 한 조각 주문할 수 있나요?" }
            ]
          },
          {
            tutorEn: "Sure! Would you like anything to drink with that?",
            tutorKo: "물론이죠! 같이 드실 음료수도 필요하세요?",
            hints: [
              { en: "Yes, orange juice, please.", ko: "네, 오렌지 주스 주세요." },
              { en: "Can I have a small cola, please?", ko: "작은 콜라 하나 주시겠어요?" },
              { en: "Just water is fine, thank you.", ko: "물만 주시면 돼요, 감사합니다." }
            ]
          },
          {
            tutorEn: "Got it! Is that for here or to go?",
            tutorKo: "알겠습니다! 여기서 드시나요, 포장해 가시나요?",
            hints: [
              { en: "For here, please!", ko: "여기서 먹고 갈게요!" },
              { en: "To go, please. I will eat at home.", ko: "포장해 주세요. 집에서 먹을 거예요." }
            ]
          },
          {
            tutorEn: "Okay! Your total is 8 dollars. Would you like ketchup too?",
            tutorKo: "좋아요! 총 8달러입니다. 케첩도 드릴까요?",
            hints: [
              { en: "Yes, two ketchups, please!", ko: "네, 케첩 두 개 주세요!" },
              { en: "No, thank you. Here is my card.", ko: "아니요 괜찮아요. 여기 카드요." }
            ]
          },
          {
            tutorEn: "Here is your food! Enjoy your meal. You ordered like a pro!",
            tutorKo: "음식 나왔습니다! 맛있게 드세요. 프로처럼 정말 잘 주문했어요!",
            hints: [
              { en: "Thank you! It looks delicious!", ko: "감사합니다! 정말 맛있어 보여요!" },
              { en: "Thanks! Have a nice day!", ko: "고마워요! 좋은 하루 보내세요!" }
            ]
          }
        ]
      },
      {
        id: 'elem-school',
        icon: '🎒',
        title: '학교생활과 좋아하는 과목',
        enTitle: 'School Life & Subjects',
        desc: '좋아하는 과목, 급식, 친한 친구 소개하기',
        keyExpressions: [
          { en: 'My favorite subject is ...', ko: '제가 제일 좋아하는 과목은 ...예요.' },
          { en: 'I go to school by ...', ko: '저는 ...을 타고 학교에 가요.' },
          { en: 'My best friend is very kind.', ko: '제 단짝 친구는 정말 친절해요.' }
        ],
        turns: [
          {
            tutorEn: "Hi! Tell me about your school. What is your favorite subject?",
            tutorKo: "안녕! 네 학교 이야기를 들려줘. 제일 좋아하는 과목이 뭐야?",
            hints: [
              { en: "My favorite subject is P.E. because I love sports!", ko: "운동을 좋아해서 체육을 제일 좋아해요!" },
              { en: "I like English and Art class.", ko: "영어랑 미술 시간을 좋아해요." },
              { en: "I enjoy Science because experiments are cool.", ko: "실험이 멋져서 과학이 재밌어요." }
            ]
          },
          {
            tutorEn: "That's awesome! How do you usually go to school?",
            tutorKo: "멋지다! 학교에는 보통 어떻게 가니?",
            hints: [
              { en: "I walk to school with my friend.", ko: "친구랑 걸어서 학교에 가요." },
              { en: "I take the bus to school every morning.", ko: "매일 아침 버스를 타고 학교에 가요." }
            ]
          },
          {
            tutorEn: "Nice! What did you eat for school lunch today?",
            tutorKo: "좋네! 오늘 학교 급식으로는 뭐 먹었어?",
            hints: [
              { en: "I ate rice, soup, and bulgogi. It was yummy!", ko: "밥이랑 국, 불고기를 먹었어요. 맛있었어요!" },
              { en: "We had curry and fruit for lunch.", ko: "점심으로 카레랑 과일이 나왔어요." }
            ]
          },
          {
            tutorEn: "Sounds delicious! You did a fantastic job talking about school!",
            tutorKo: "정말 맛있었겠다! 학교 이야기 정말 훌륭하게 잘했어!",
            hints: [
              { en: "Thank you! That was really fun!", ko: "고마워요! 정말 재미있었어요!" }
            ]
          }
        ]
      },
      {
        id: 'elem-weekend',
        icon: '🎡',
        title: '주말 계획 이야기하기',
        enTitle: 'Fun Weekend Plans',
        desc: '이번 주말에 가족·친구와 하고 싶은 일 말하기',
        keyExpressions: [
          { en: 'This weekend, I am going to ...', ko: '이번 주말에 저는 ...할 거예요.' },
          { en: 'I want to go to the park.', ko: '공원에 가고 싶어요.' }
        ],
        turns: [
          {
            tutorEn: "Yay, the weekend is coming! What are you going to do this weekend?",
            tutorKo: "신난다, 주말이 다가오고 있어! 이번 주말에 뭐 할 거야?",
            hints: [
              { en: "I am going to visit my grandparents with my family.", ko: "가족들과 할머니 댁에 갈 거예요." },
              { en: "I want to ride my bike at the park.", ko: "공원에서 자전거를 타고 싶어요." },
              { en: "I will watch a fun movie at home.", ko: "집에서 재미있는 영화를 볼 거예요." }
            ]
          },
          {
            tutorEn: "That sounds wonderful! Who are you going with?",
            tutorKo: "정말 멋지다! 누구랑 같이 갈 거야?",
            hints: [
              { en: "I am going with my mom, dad, and little sister.", ko: "엄마, 아빠, 여동생이랑 같이 가요." },
              { en: "I am going with my best friends!", ko: "가장 친한 친구들이랑 가요!" }
            ]
          },
          {
            tutorEn: "Have the best weekend ever! You spoke English so well today!",
            tutorKo: "최고의 주말 보내! 오늘 영어 정말 잘 말했어!",
            hints: [
              { en: "Thank you! Have a great weekend too!", ko: "고마워요! 선생님도 좋은 주말 보내세요!" }
            ]
          }
        ]
      }
    ]
  },

  middle: {
    id: 'middle',
    label: '중등 수준',
    emoji: '📘',
    defaultSpeed: 0.98,
    topics: [
      {
        id: 'mid-cafe',
        icon: '☕',
        title: '카페에서 주문 & 옵션 요청',
        enTitle: 'Ordering & Customizing at a Cafe',
        desc: '사이즈, 얼음 양, 디저트 추천을 자연스럽게 요청하기',
        keyExpressions: [
          { en: 'Could I get an iced latte with less ice?', ko: '얼음 적게 아이스 라떼 한 잔 주실 수 있나요?' },
          { en: 'What do you recommend here?', ko: '여기 추천 메뉴가 뭔가요?' },
          { en: 'Is Wi-Fi available here?', ko: '여기 와이파이 사용 가능한가요?' }
        ],
        turns: [
          {
            tutorEn: "Hi there! Welcome to Cozy Bean Cafe. What can I get started for you today?",
            tutorKo: "안녕하세요! 코지 빈 카페에 오신 걸 환영합니다. 오늘 어떤 메뉴로 준비해 드릴까요?",
            hints: [
              { en: "Hi! Could I get a medium iced Americano with less ice, please?", ko: "안녕하세요! 미디엄 아이스 아메리카노 얼음 적게 주실 수 있나요?" },
              { en: "Hello! I'm not sure yet. What is the most popular drink here?", ko: "안녕하세요! 아직 못 골랐어요. 여기 제일 인기 있는 음료가 뭐예요?" },
              { en: "Can I have a hot chocolate with whipped cream on top?", ko: "휘핑크림 올린 핫초코 한 잔 주시겠어요?" }
            ]
          },
          {
            tutorEn: "Great choice! Our strawberry smoothie and caramel latte are super popular too. Would you like any dessert to go with it?",
            tutorKo: "좋은 선택이에요! 딸기 스무디랑 카라멜 라떼도 인기 많아요. 같이 드실 디저트도 필요하신가요?",
            hints: [
              { en: "Yes, I'll take one chocolate croissant, warmed up please.", ko: "네, 초코 크루아상 하나 따뜻하게 데워주세요." },
              { en: "No thanks, just the drink is enough for me.", ko: "아니요 괜찮아요, 음료만 충분합니다." },
              { en: "Do you have any cheesecake left today?", ko: "오늘 치즈케이크 남은 거 있나요?" }
            ]
          },
          {
            tutorEn: "Sure thing! Will you be staying here or taking it to go?",
            tutorKo: "물론이죠! 매장에서 드실 건가요, 테이크아웃 하실 건가요?",
            hints: [
              { en: "I'll stay here. By the way, what is the Wi-Fi password?", ko: "여기서 마실게요. 그런데 와이파이 비밀번호가 어떻게 되나요?" },
              { en: "To go, please. Could I also get a cup sleeve?", ko: "테이크아웃 해주세요. 컵홀더도 하나 주실 수 있나요?" }
            ]
          },
          {
            tutorEn: "The Wi-Fi password is written on the bottom of your receipt. Your order will be ready in two minutes!",
            tutorKo: "와이파이 비밀번호는 영수증 하단에 적혀 있어요. 주문하신 메뉴는 2분 뒤에 나옵니다!",
            hints: [
              { en: "Awesome, thank you so much! Where can I pick it up?", ko: "좋아요, 정말 감사합니다! 어디서 픽업하면 되나요?" },
              { en: "Thanks! I'll wait over by the window.", ko: "감사합니다! 창가 쪽에서 기다릴게요." }
            ]
          },
          {
            tutorEn: "Right at the left counter! You sounded super natural ordering in English today.",
            tutorKo: "왼쪽 카운터에서 받으시면 돼요! 오늘 영어 주문이 정말 자연스러웠어요.",
            hints: [
              { en: "Thank you! That was great practice!", ko: "감사합니다! 정말 좋은 연습이었어요!" }
            ]
          }
        ]
      },
      {
        id: 'mid-directions',
        icon: '🗺️',
        title: '길 묻기 & 대중교통 이용',
        enTitle: 'Asking Directions & Subway',
        desc: '해외에서 지하철역, 관광지 가는 길 묻고 확인하기',
        keyExpressions: [
          { en: 'Excuse me, how do I get to ...?', ko: '실례합니다, ...에 어떻게 가나요?' },
          { en: 'How long does it take on foot?', ko: '걸어서 얼마나 걸리나요?' },
          { en: 'Which exit should I take?', ko: '몇 번 출구로 나가야 하나요?' }
        ],
        turns: [
          {
            tutorEn: "Oh, hi! You look like you're looking for somewhere. Do you need help finding directions?",
            tutorKo: "어, 안녕하세요! 어딘가를 찾고 계신 것 같은데, 길 찾는 거 도와드릴까요?",
            hints: [
              { en: "Yes, please! Excuse me, how do I get to the nearest subway station?", ko: "네, 부탁드려요! 가장 가까운 지하철역에 어떻게 가나요?" },
              { en: "Thanks! I'm trying to find the City Museum. Is it far from here?", ko: "감사해요! 시립 박물관을 찾고 있는데 여기서 먼가요?" }
            ]
          },
          {
            tutorEn: "Not far at all! Go straight for two blocks and turn right at the bakery. You'll see it right across the street.",
            tutorKo: "전혀 안 멀어요! 두 블록 직진해서 빵집에서 우회전하세요. 길 건너편에 바로 보일 거예요.",
            hints: [
              { en: "Got it! How long does it take to walk there?", ko: "알겠습니다! 거기까지 걸어서 얼마나 걸리나요?" },
              { en: "So two blocks straight and turn right, correct?", ko: "두 블록 직진 후 우회전 맞죠?" }
            ]
          },
          {
            tutorEn: "Yes, exactly! It only takes about five minutes on foot. Enjoy your trip!",
            tutorKo: "네, 정확해요! 걸어서 딱 5분밖에 안 걸려요. 즐거운 여행 되세요!",
            hints: [
              { en: "Thank you so much for your help! Have a wonderful day!", ko: "도와주셔서 정말 감사합니다! 멋진 하루 보내세요!" }
            ]
          }
        ]
      },
      {
        id: 'mid-hobbies',
        icon: '🎬',
        title: '영화·음악·취미 수다 떨기',
        enTitle: 'Talking About Movies & Hobbies',
        desc: '최근 본 영화, 좋아하는 K-POP, 게임 이야기 나누기',
        keyExpressions: [
          { en: 'I am really into ... these days.', ko: '요즘 ...에 완전 빠져 있어요.' },
          { en: 'Have you seen ... recently?', ko: '최근에 ... 본 적 있어요?' }
        ],
        turns: [
          {
            tutorEn: "Hey! What are you really into these days? Any cool movies, music, or games?",
            tutorKo: "안녕! 요즘 푹 빠져 있는 거 있어? 재밌는 영화나 음악, 게임 같은 거!",
            hints: [
              { en: "I'm really into listening to K-pop and watching action movies these days.", ko: "요즘 케이팝 듣기랑 액션 영화 보는 데 푹 빠져 있어요." },
              { en: "I've been playing a new adventure game with my friends after school.", ko: "방과 후에 친구들이랑 새 어드벤처 게임을 하고 있어요." }
            ]
          },
          {
            tutorEn: "Oh nice! What makes you like it so much?",
            tutorKo: "오 좋네! 어떤 점이 그렇게 좋아?",
            hints: [
              { en: "It helps me relieve stress and the story is really exciting!", ko: "스트레스도 풀리고 스토리가 정말 흥미진진해요!" },
              { en: "The soundtrack is amazing and I can enjoy it with my friends.", ko: "사운드트랙이 멋지고 친구들과 같이 즐길 수 있어서 좋아요." }
            ]
          },
          {
            tutorEn: "I totally agree! Maybe you can recommend one to me next time. Great conversation today!",
            tutorKo: "완전 공감해! 다음엔 나한테도 하나 추천해 줘. 오늘 대화 정말 좋았어!",
            hints: [
              { en: "Sure! I'll definitely recommend my favorite one next time!", ko: "물론이죠! 다음에 제가 제일 좋아하는 걸 꼭 추천해 드릴게요!" }
            ]
          }
        ]
      },
      {
        id: 'mid-shopping',
        icon: '👟',
        title: '쇼핑몰에서 사이즈 교환하기',
        enTitle: 'Shopping & Trying Things On',
        desc: '옷·운동화 사이즈 문의, 입어보기, 할인 확인하기',
        keyExpressions: [
          { en: 'Do you have this in a larger size?', ko: '이거 한 사이즈 큰 거 있나요?' },
          { en: 'Can I try this on?', ko: '이거 입어봐도 될까요?' }
        ],
        turns: [
          {
            tutorEn: "Welcome! Are you looking for anything special today?",
            tutorKo: "어서 오세요! 오늘 특별히 찾으시는 상품이 있으신가요?",
            hints: [
              { en: "Hi! I'm looking for a comfortable hoodie for spring.", ko: "안녕하세요! 봄에 입을 편한 후드티를 찾고 있어요." },
              { en: "I'm just browsing, thanks! Actually, can I try these sneakers on?", ko: "그냥 둘러보고 있어요! 아, 혹시 이 운동화 신어봐도 될까요?" }
            ]
          },
          {
            tutorEn: "Of course! The fitting room is right over there. How does it fit?",
            tutorKo: "물론이죠! 탈의실은 바로 저쪽에 있어요. 사이즈는 잘 맞으시나요?",
            hints: [
              { en: "It's a little tight. Do you have this in one size bigger?", ko: "조금 끼네요. 이거 한 사이즈 더 큰 걸로 있나요?" },
              { en: "It fits perfectly! Is it on sale right now?", ko: "딱 맞아요! 지금 할인 중인 상품인가요?" }
            ]
          },
          {
            tutorEn: "Yes, it's 20% off today! You handled shopping in English effortlessly!",
            tutorKo: "네, 오늘 20% 할인 중이에요! 영어로 쇼핑하는 거 정말 능숙하게 잘하셨어요!",
            hints: [
              { en: "Awesome, I'll take it! Thank you!", ko: "좋아요, 이걸로 살게요! 감사합니다!" }
            ]
          }
        ]
      }
    ]
  },

  high: {
    id: 'high',
    label: '고등 수준',
    emoji: '🎓',
    defaultSpeed: 1.08,
    topics: [
      {
        id: 'high-career',
        icon: '🚀',
        title: '진로와 미래 계획 이야기하기',
        enTitle: 'Future Career & Goals',
        desc: '관심 분야, 대학/진로 목표, 이유를 논리적으로 설명하기',
        keyExpressions: [
          { en: 'In the long run, I hope to work in ...', ko: '장기적으로는 ... 분야에서 일하고 싶습니다.' },
          { en: 'What motivates me the most is ...', ko: '저에게 가장 큰 동기가 되는 것은 ...입니다.' },
          { en: 'To achieve this goal, I am currently ...', ko: '이 목표를 이루기 위해 현재 ...하고 있습니다.' }
        ],
        turns: [
          {
            tutorEn: "Hey! It's great to catch up. Have you given much thought to what career path you want to pursue in the future?",
            tutorKo: "안녕! 오랜만이네. 앞으로 어떤 진로나 직업을 추구하고 싶은지 많이 생각해 봤어?",
            hints: [
              { en: "I'm really interested in software engineering because I enjoy solving real-world problems with technology.", ko: "기술로 현실 문제를 푸는 걸 좋아해서 소프트웨어 개발에 관심이 많아요." },
              { en: "Honestly, I'm still exploring, but I'm leaning toward international business or marketing.", ko: "솔직히 아직 탐색 중이지만, 국제 경영이나 마케팅 쪽으로 기울고 있어요." },
              { en: "In the long run, I hope to work in healthcare so I can directly help people.", ko: "장기적으로는 사람들을 직접 도울 수 있는 의료 분야에서 일하고 싶어요." }
            ]
          },
          {
            tutorEn: "That's a really thoughtful direction. What steps are you taking right now to prepare for that field?",
            tutorKo: "정말 깊이 있는 방향이네. 그 분야를 준비하기 위해 지금 어떤 노력을 하고 있어?",
            hints: [
              { en: "To build a strong foundation, I'm practicing English daily and joining related school clubs.", ko: "탄탄한 기초를 쌓기 위해 매일 영어를 연습하고 관련 학교 동아리에 참여하고 있어요." },
              { en: "I've been watching online lectures and working on small personal projects on weekends.", ko: "주말마다 온라인 강의를 듣고 작은 개인 프로젝트를 진행하고 있어요." }
            ]
          },
          {
            tutorEn: "Consistency like that really pays off! What do you think will be the biggest challenge along the way?",
            tutorKo: "그런 꾸준함이 정말 큰 결실을 맺을 거야! 그 과정에서 가장 큰 어려움은 무엇일 것 같아?",
            hints: [
              { en: "Probably managing time between school exams and my personal goals, so I'm trying to stay organized.", ko: "아마 학교 시험과 개인 목표 사이의 시간 관리일 것 같아서 체계적으로 계획을 세우려 해요." },
              { en: "Staying confident when I fail, but I try to view mistakes as learning opportunities.", ko: "실패했을 때 자신감을 유지하는 거지만, 실수를 배움의 기회로 보려고 노력해요." }
            ]
          },
          {
            tutorEn: "What a mature mindset! Your English articulation and vocabulary were impressive today.",
            tutorKo: "정말 성숙한 마인드네! 오늘 영어 표현력과 어휘가 정말 인상적이었어.",
            hints: [
              { en: "Thank you! Discussing my goals in English really helped clarify my thoughts.", ko: "감사해요! 영어로 목표를 이야기하니 제 생각도 더 명확해졌어요." }
            ]
          }
        ]
      },
      {
        id: 'high-tech',
        icon: '📱',
        title: '스마트폰·AI와 일상생활 토론',
        enTitle: 'Smartphones, AI & Daily Life',
        desc: 'AI와 SNS의 장단점을 균형 있게 의견 말하기',
        keyExpressions: [
          { en: 'On the one hand, ... On the other hand, ...', ko: '한편으로는 ... 다른 한편으로는 ...' },
          { en: 'I strongly believe that balance is key.', ko: '저는 균형이 핵심이라고 강하게 믿습니다.' }
        ],
        turns: [
          {
            tutorEn: "Let's discuss a hot topic! Do you think AI and smartphones make students' lives better or more distracting?",
            tutorKo: "요즘 핫한 주제로 이야기해 볼까! AI와 스마트폰이 학생들의 삶을 더 좋게 만든다고 생각해, 아니면 집중력을 더 방해한다고 생각해?",
            hints: [
              { en: "On the one hand, AI saves a lot of time for studying, but on the other hand, social media can be super distracting.", ko: "한편으로는 AI가 공부 시간을 많이 줄여주지만, 다른 한편으로는 SNS가 집중력을 크게 방해해요." },
              { en: "I think it depends on how we use them. With self-control, they are powerful learning tools.", ko: "어떻게 쓰느냐에 달렸다고 생각해요. 자기 조절만 된다면 강력한 학습 도구죠." }
            ]
          },
          {
            tutorEn: "That's a very balanced perspective! Do you have any personal habit to avoid spending too much time on your phone?",
            tutorKo: "아주 균형 잡힌 시각이네! 폰을 너무 오래 보지 않기 위해 실천하는 개인적인 습관이 있어?",
            hints: [
              { en: "I set app time limits and put my phone in another room while studying.", ko: "앱 사용 시간 제한을 걸어두고 공부할 때는 폰을 다른 방에 둬요." },
              { en: "I turn off non-essential notifications so I don't check my screen constantly.", ko: "화면을 계속 보지 않도록 불필요한 알림을 꺼둬요." }
            ]
          },
          {
            tutorEn: "Smart strategy! You expressed complex ideas so clearly in English today.",
            tutorKo: "똑똑한 전략이야! 오늘 복잡한 생각을 영어로 정말 명쾌하게 잘 표현했어.",
            hints: [
              { en: "Thanks! I enjoyed debating this topic with you.", ko: "감사합니다! 이 주제로 토론해서 즐거웠어요." }
            ]
          }
        ]
      },
      {
        id: 'high-travel',
        icon: '✈️',
        title: '해외여행 돌발 상황 해결하기',
        enTitle: 'Solving Travel Troubles',
        desc: '항공편 지연, 호텔 체크인 문제, 분실물 신고 대응하기',
        keyExpressions: [
          { en: 'I was wondering if you could help me with ...', ko: '혹시 ...에 대해 도와주실 수 있을까요?' },
          { en: 'Is there any chance I could get a refund or a replacement?', ko: '환불이나 교체를 받을 수 있을까요?' }
        ],
        turns: [
          {
            tutorEn: "Good afternoon, front desk! Welcome to Grand Hotel. How may I assist you?",
            tutorKo: "안녕하세요, 프런트 데스크입니다! 그랜드 호텔에 오신 걸 환영합니다. 무엇을 도와드릴까요?",
            hints: [
              { en: "Hi, I booked a non-smoking room with two beds, but my room only has one bed.", ko: "안녕하세요, 트윈 금연실을 예약했는데 제 방에 침대가 하나뿐이에요." },
              { en: "I was wondering if you could help me—the air conditioner in my room isn't working properly.", ko: "혹시 도와주실 수 있을까요—제 방 에어컨이 제대로 작동하지 않아요." }
            ]
          },
          {
            tutorEn: "I sincerely apologize for the inconvenience! Let me check our availability right away. Would you prefer switching to a quiet room on a higher floor?",
            tutorKo: "불편을 드려 진심으로 죄송합니다! 바로 빈 방을 확인해 볼게요. 더 높은 층의 조용한 방으로 옮겨드릴까요?",
            hints: [
              { en: "Yes, that would be wonderful! Thank you for handling this so quickly.", ko: "네, 그러면 정말 좋겠습니다! 빠르게 처리해 주셔서 감사해요." },
              { en: "Sure, and could we also get a late check-out tomorrow if possible?", ko: "네, 그리고 가능하다면 내일 레이트 체크아웃도 될까요?" }
            ]
          },
          {
            tutorEn: "Absolutely, we've upgraded your room and added complimentary late check-out. You handled that situation politely and persuasively!",
            tutorKo: "물론입니다, 객실 업그레이드와 무료 레이트 체크아웃을 적용해 드렸습니다. 정말 정중하고 설득력 있게 대처하셨어요!",
            hints: [
              { en: "I really appreciate your kindness. Thanks again!", ko: "친절에 정말 감사드립니다. 다시 한번 고마워요!" }
            ]
          }
        ]
      },
      {
        id: 'high-env',
        icon: '🌍',
        title: '환경 보호와 일상 속 작은 실천',
        enTitle: 'Eco-Friendly Daily Habits',
        desc: '일회용품 줄이기, 텀블러 사용 등 일상 습관 설명하기',
        keyExpressions: [
          { en: 'Even small everyday habits can make a big difference.', ko: '작은 일상 습관도 큰 차이를 만들 수 있습니다.' },
          { en: 'I try to cut down on single-use plastics.', ko: '일회용 플라스틱 사용을 줄이려고 노력해요.' }
        ],
        turns: [
          {
            tutorEn: "Climate change is in the news almost every day. Are there any eco-friendly habits you try to practice in daily life?",
            tutorKo: "기후 변화가 거의 매일 뉴스에 나오잖아. 일상에서 실천하려고 노력하는 친환경 습관이 있어?",
            hints: [
              { en: "I always carry a reusable tumbler to cut down on disposable plastic cups.", ko: "일회용 플라스틱 컵을 줄이기 위해 항상 텀블러를 가지고 다녀요." },
              { en: "I try to use public transportation and sort recycling carefully at home.", ko: "대중교통을 이용하고 집에서 분리수거를 꼼꼼히 하려고 노력해요." }
            ]
          },
          {
            tutorEn: "That's awesome! Do you think individual actions are enough, or do companies need to change more?",
            tutorKo: "멋지다! 개인의 실천만으로 충분하다고 생각해, 아니면 기업들이 더 많이 바뀌어야 할까?",
            hints: [
              { en: "Both are essential. Individual habits raise awareness, while companies can create large-scale impact.", ko: "둘 다 필수적이에요. 개인의 습관은 인식을 높이고, 기업은 대규모 변화를 만들 수 있으니까요." }
            ]
          },
          {
            tutorEn: "Spot on! That was a truly articulate answer. Great job today!",
            tutorKo: "정확해! 정말 조리 있는 답변이었어. 오늘 수고 많았어!",
            hints: [
              { en: "Thank you! I learned a lot of useful expressions today.", ko: "감사합니다! 오늘 유용한 표현을 많이 배웠어요." }
            ]
          }
        ]
      }
    ]
  }
};
