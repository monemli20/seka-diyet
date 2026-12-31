/* ==========================================================
   Body — Vücut analizi hesaplamaları (PUANDAN BAĞIMSIZ GÖSTERGELER)
   VKİ, sağlıklı kilo aralığı, ideal hedef kilo, günlük kalori/su rehberi
   ========================================================== */
const Body = (() => {
  const ACTIVITY = {
    sedentary: { label: 'Masa başı (çok az hareket)', factor: 1.2 },
    light:     { label: 'Hafif aktif (haftada 1-3 gün)', factor: 1.375 },
    moderate:  { label: 'Orta aktif (haftada 3-5 gün)', factor: 1.55 },
    active:    { label: 'Çok aktif (haftada 6-7 gün)', factor: 1.725 },
  };

  const round1 = (n) => Math.round(n * 10) / 10;

  function bmi(weight, heightCm) {
    const h = heightCm / 100;
    return weight / (h * h);
  }

  function bmiCategory(v) {
    if (v < 18.5) return { label: 'Zayıf', color: '#60a5fa' };
    if (v < 25)   return { label: 'Normal', color: '#22c55e' };
    if (v < 30)   return { label: 'Fazla Kilolu', color: '#facc15' };
    if (v < 35)   return { label: 'Obez (1. Derece)', color: '#fb923c' };
    if (v < 40)   return { label: 'Obez (2. Derece)', color: '#ef4444' };
    return { label: 'Obez (3. Derece)', color: '#dc2626' };
  }

  // Yaşa göre hedef VKİ: yaş ilerledikçe biraz daha yüksek VKİ sağlıklı kabul edilir
  function targetBmiForAge(age) {
    if (age < 35) return 22;
    if (age < 55) return 23;
    return 24;
  }

  function analyze(profile, currentWeight) {
    const { age, height, gender, startWeight, targetWeight, activity } = profile || {};
    if (!age || !height || !startWeight || !gender) return null;
    const w = currentWeight || startWeight;
    const h2 = (height / 100) ** 2;

    const currentBmi = round1(bmi(w, height));
    const targetBmi = targetBmiForAge(age);
    const idealWeight = round1(targetBmi * h2);
    const hasCustomGoal = !!(targetWeight && targetWeight >= 35 && targetWeight <= 250);
    const goalWeight = hasCustomGoal ? round1(targetWeight) : idealWeight;
    const healthyMin = round1(18.5 * h2);
    const healthyMax = round1(24.9 * h2);

    // Hedefe yakınlık: başlangıçtan seçilen hedef kiloya (yoksa ideale) giden yolun yüzdesi
    const totalToLose = startWeight - goalWeight;
    const lost = startWeight - w;
    let progress = totalToLose > 0 ? (lost / totalToLose) * 100 : 100;
    progress = Math.max(0, Math.min(100, progress));

    // Mifflin-St Jeor bazal metabolizma
    const bmr = 10 * w + 6.25 * height - 5 * age + (gender === 'male' ? 5 : -161);
    const tdee = bmr * (ACTIVITY[activity]?.factor || 1.375);
    // Sağlıklı yağ yakımı: günlük ~500 kcal açık, ama tabanın altına düşme
    const floor = gender === 'male' ? 1500 : 1200;
    const dietCalories = Math.max(floor, Math.round((tdee - 500) / 10) * 10);

    // Su: ~33 ml/kg, 2.0 - 4.0 L arasında sınırla
    const water = round1(Math.max(2, Math.min(4, w * 0.033)));

    return {
      weight: w,
      bmi: currentBmi,
      category: bmiCategory(currentBmi),
      idealWeight, goalWeight, hasCustomGoal, healthyMin, healthyMax, targetBmi,
      remaining: round1(Math.max(0, w - goalWeight)),
      lost: round1(lost),
      progress: Math.round(progress),
      bmr: Math.round(bmr),
      tdee: Math.round(tdee),
      dietCalories,
      water,
      weeksEstimate: Math.ceil(Math.max(0, w - goalWeight) / 0.5), // haftada ~0.5 kg
    };
  }

  return { ACTIVITY, analyze, bmiCategory };
})();
