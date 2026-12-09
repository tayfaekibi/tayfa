-- 046: Günün bilgisi — dar ekranlarda kutuya 3 satırda sığmayan beş kısa cümle kısaltıldı (uygulamadaki listeyle aynı)
update public.daily_facts set short = 'Terracotta Ordusu, kuyu kazan köylülerce bulundu.' where short = 'Terracotta Ordusu bir köylünün kuyu kazarken bulduğu parçalarla ortaya çıktı.';
update public.daily_facts set short = 'Avrupa''da savaştan kalan bombalar yüzünden hâlâ tahliye yapılıyor.' where short = 'Avrupa''da İkinci Dünya Savaşı''ndan kalan bombalar yüzünden hâlâ tahliyeler yapılıyor.';
update public.daily_facts set short = 'Dünyanın en uzun orta açıklıklı asma köprüsü Çanakkale''dedir.' where short = 'Çanakkale Boğazı''nın üzerinde dünyanın en uzun orta açıklıklı asma köprüsü var.';
update public.daily_facts set short = 'Kürk Mantolu Madonna, yazılışından 70 yıl sonra çok satanlara girdi.' where short = 'Sabahattin Ali''nin Kürk Mantolu Madonna''sı ölümünden on yıllar sonra çok satanlara girdi.';
update public.daily_facts set short = 'Deprem erken uyarısı, sinyalin dalgalardan hızlı gitmesine dayanır.' where short = 'Deprem erken uyarısı, sinyallerin deprem dalgalarından hızlı gitmesine dayanır.';
