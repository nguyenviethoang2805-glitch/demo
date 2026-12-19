BEGIN;

-- Campus anchor coordinates are from OpenStreetMap contributors (ODbL 1.0).
-- Place names, street numbers, prices, hours, and ratings are illustrative demo data.
CREATE TEMP TABLE unigo_seed_places (
    campus_slug TEXT NOT NULL,
    slug TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    address TEXT NOT NULL,
    bearing_degrees NUMERIC(6, 2) NOT NULL,
    distance_km NUMERIC(4, 2) NOT NULL,
    avg_price INTEGER NOT NULL,
    rating NUMERIC(2, 1) NOT NULL,
    reviews_count INTEGER NOT NULL,
    is_open BOOLEAN NOT NULL,
    opening_hours TEXT NOT NULL,
    tags TEXT[] NOT NULL,
    menu_names TEXT[] NOT NULL
) ON COMMIT DROP;

INSERT INTO campuses (name, slug, address, latitude, longitude)
VALUES
    (
        'Đại học Công nghệ Giao thông Vận tải (UTT)',
        'utt-demo',
        'Số 54 Phố Triều Khúc, Thanh Liệt, Hà Nội',
        20.984105, 105.798244
    ),
    (
        'Đại học Bách khoa Hà Nội',
        'hust',
        'Cổng chính, số 1 Đại Cồ Việt, Hai Bà Trưng, Hà Nội',
        21.005527, 105.843593
    ),
    (
        'Đại học Kinh tế Quốc dân (NEU)',
        'neu',
        'Cổng chính, số 207 Giải Phóng, Hai Bà Trưng, Hà Nội',
        20.999746, 105.843497
    ),
    (
        'Đại học Thương mại',
        'thuong-mai',
        'Cổng chính, số 79 Hồ Tùng Mậu, Cầu Giấy, Hà Nội',
        21.036469, 105.775160
    )
ON CONFLICT (slug) DO NOTHING;

UPDATE campuses
SET name = 'Đại học Công nghệ Giao thông Vận tải (UTT)',
    address = 'Số 54 Phố Triều Khúc, Thanh Liệt, Hà Nội',
    latitude = 20.984105,
    longitude = 105.798244
WHERE slug = 'utt-demo';

UPDATE campuses SET latitude = 21.005527, longitude = 105.843593 WHERE slug = 'hust';
UPDATE campuses SET latitude = 20.999746, longitude = 105.843497 WHERE slug = 'neu';
UPDATE campuses SET latitude = 21.036469, longitude = 105.775160 WHERE slug = 'thuong-mai';

INSERT INTO unigo_seed_places (
    campus_slug, slug, name, category, address, bearing_degrees, distance_km,
    avg_price, rating, reviews_count, is_open, opening_hours, tags, menu_names
)
VALUES
    ('utt-demo', 'bep-nha-minh', 'Bếp Nhà Mình', 'food', 'Ngõ 54 Triều Khúc, Thanh Liệt, Hà Nội', 18, 0.10, 45000, 4.8, 286, TRUE, '08:00 – 22:00', ARRAY['cơm sinh viên', 'cơm gà', 'ăn no'], ARRAY['Cơm gà sốt nấm', 'Cơm rang dưa bò', 'Trà tắc nhà làm']),
    ('utt-demo', 'mi-cay-seoul-7-cap-do', 'Mì Cay Seoul 7 Cấp Độ', 'food', 'Số 12 ngõ 54 Triều Khúc, Thanh Liệt, Hà Nội', 255, 0.20, 59000, 4.6, 194, TRUE, '10:00 – 22:00', ARRAY['mì cay', 'tokbokki', 'đi nhóm'], ARRAY['Mì cay hải sản', 'Tokbokki phô mai', 'Trà đào']),
    ('utt-demo', 'lau-phan-my-dinh', 'Lẩu Phan — Mỹ Đình', 'food', 'Số 7 ngõ 2 Triều Khúc, Thanh Liệt, Hà Nội', 230, 0.75, 139000, 4.7, 412, TRUE, '11:00 – 23:00', ARRAY['lẩu', 'đi nhóm', 'buffet'], ARRAY['Buffet bò', 'Buffet hải sản']),
    ('utt-demo', 'cham-coffee-chill', 'Chạm Coffee & Chill', 'cafe', 'Số 18 Phố Triều Khúc, Thanh Liệt, Hà Nội', 35, 0.20, 38000, 4.7, 205, TRUE, '07:30 – 23:00', ARRAY['học nhóm', 'ổ điện', 'cà phê muối'], ARRAY['Cà phê muối', 'Trà sữa ô long', 'Bánh sừng bò']),
    ('utt-demo', 'tiem-ca-phe-thang-10', 'Tiệm Cà Phê Tháng 10', 'cafe', 'Số 8 ngõ 54 Triều Khúc, Thanh Liệt, Hà Nội', 205, 0.40, 42000, 4.9, 367, TRUE, '08:00 – 22:00', ARRAY['matcha', 'cold brew', 'học bài'], ARRAY['Cold brew cam', 'Matcha latte', 'Trà đào cam sả']),
    ('utt-demo', 'banh-mi-chao-co-ba', 'Bánh Mì Chảo Cô Ba', 'snack', 'Số 25 Phố Triều Khúc, Thanh Liệt, Hà Nội', 12, 0.15, 32000, 4.5, 173, TRUE, '06:30 – 14:00', ARRAY['ăn sáng', 'bánh mì chảo', 'giá sinh viên'], ARRAY['Bánh mì chảo thường', 'Bánh mì chảo bò sốt vang']),
    ('utt-demo', 'tra-chanh-bui-pho', 'Trà Chanh Bụi Phố', 'snack', 'Số 31 ngõ 2 Triều Khúc, Thanh Liệt, Hà Nội', 192, 0.35, 22000, 4.4, 156, TRUE, '09:00 – 23:30', ARRAY['trà chanh', 'ăn vặt', 'ngồi nhóm'], ARRAY['Trà chanh truyền thống', 'Nem chua rán']),
    ('utt-demo', 'rap-beta-cineplex', 'Rạp Beta Cineplex', 'entertainment', 'Số 21 Nguyễn Trãi, Thanh Xuân Trung, Thanh Xuân, Hà Nội', 135, 0.35, 85000, 4.6, 528, TRUE, '09:00 – 00:00', ARRAY['xem phim', 'vé sinh viên', 'đi nhóm'], ARRAY['Vé 2D sinh viên', 'Combo bắp nước']),
    ('utt-demo', 'com-nieu-ngo-nho', 'Cơm Niêu Ngõ Nhỏ', 'food', 'Ngõ 82 Phố Triều Khúc, Thanh Liệt, Hà Nội', 270, 0.55, 55000, 4.5, 132, TRUE, '10:00 – 21:30', ARRAY['cơm niêu', 'cơm gia đình', 'ăn trưa'], ARRAY['Cơm niêu cá kho', 'Cơm niêu gà rang']),
    ('utt-demo', 'ca-phe-vuon-nang', 'Cà Phê Vườn Nắng', 'cafe', 'Số 39 Nguyễn Trãi, Thanh Xuân Trung, Thanh Xuân, Hà Nội', 20, 1.15, 175000, 4.6, 241, TRUE, '07:00 – 22:30', ARRAY['cà phê rang xay', 'brunch', 'ngồi ban công'], ARRAY['Brunch trứng Benedict', 'Cà phê pour-over', 'Bánh chuối nướng']),
    ('utt-demo', 'roastery-goc-may', 'Góc Mây Roastery', 'cafe', 'Số 16 Tân Triều, Thanh Liệt, Hà Nội', 165, 1.35, 190000, 4.8, 318, TRUE, '08:00 – 23:00', ARRAY['cà phê đặc sản', 'bánh ngọt', 'làm việc'], ARRAY['Cà phê Ethiopia pour-over', 'Set bánh ngọt thủ công']),
    ('utt-demo', 'banh-goi-ba-hanh', 'Bánh Gối Bà Hạnh', 'snack', 'Số 17 Khương Đình, Hạ Đình, Thanh Xuân, Hà Nội', 335, 1.55, 28000, 4.3, 92, FALSE, '09:00 – 18:30', ARRAY['bánh gối', 'ăn xế', 'đồ chiên'], ARRAY['Bánh gối nhân thịt', 'Nem rán mini']),
    ('utt-demo', 'oc-nong-ngo-165', 'Ốc Nóng Ngõ 165', 'snack', 'Ngõ 165 Khương Đình, Hạ Đình, Thanh Xuân, Hà Nội', 75, 1.80, 165000, 4.6, 289, TRUE, '16:00 – 23:00', ARRAY['ốc nóng', 'ăn khuya', 'đi nhóm'], ARRAY['Ốc hương rang muối', 'Ngao hấp sả', 'Nem chua rán']),
    ('utt-demo', 'ban-bi-a-tia-chop', 'Bàn Bi-a Tia Chớp', 'recreation', 'Số 28 Tân Triều, Thanh Liệt, Hà Nội', 220, 0.90, 30000, 4.2, 117, TRUE, '09:00 – 01:00', ARRAY['bi-a', 'đi nhóm', 'giải trí'], ARRAY['Giờ chơi bi-a', 'Nước ngọt lon']),
    ('utt-demo', 'san-cau-long-song-xanh', 'Sân Cầu Lông Sông Xanh', 'recreation', 'Số 14 Phùng Khoang, Trung Văn, Nam Từ Liêm, Hà Nội', 300, 1.35, 110000, 4.5, 193, TRUE, '05:30 – 23:00', ARRAY['cầu lông', 'đặt sân', 'thuê vợt'], ARRAY['Sân cầu lông 1 giờ', 'Thuê vợt và cầu']),
    ('utt-demo', 'bowling-sao-mai', 'Bowling Sao Mai', 'recreation', 'Số 6 Nguyễn Xiển, Hạ Đình, Thanh Xuân, Hà Nội', 245, 2.10, 130000, 4.4, 264, TRUE, '10:00 – 23:00', ARRAY['bowling', 'đi nhóm', 'cuối tuần'], ARRAY['Một game bowling', 'Thuê giày bowling']),
    ('utt-demo', 'leo-nui-trong-nha-da-trang', 'Leo Núi Trong Nhà Đá Trắng', 'recreation', 'Số 10 Nguyễn Xiển, Hạ Đình, Thanh Xuân, Hà Nội', 235, 2.35, 210000, 4.7, 356, TRUE, '09:00 – 21:30', ARRAY['leo núi trong nhà', 'vận động', 'thử thách'], ARRAY['Vé leo núi cơ bản', 'Vé trải nghiệm kèm hướng dẫn']),
    ('utt-demo', 've-xem-phim-ngay-moi', 'Rạp Chiếu Phim Ngày Mới', 'entertainment', 'Số 12 Nguyễn Xiển, Hạ Đình, Thanh Xuân, Hà Nội', 235, 2.05, 31000, 4.4, 328, TRUE, '09:00 – 00:00', ARRAY['phim sinh viên', 'vé ngày thường', 'rạp phim'], ARRAY['Vé phim suất sáng', 'Bắp rang cỡ nhỏ']),
    ('utt-demo', 'phong-game-lantern', 'Phòng Game Lantern', 'entertainment', 'Số 27 Khuất Duy Tiến, Thanh Xuân Bắc, Thanh Xuân, Hà Nội', 250, 2.20, 120000, 4.5, 207, TRUE, '10:00 – 02:00', ARRAY['game thùng', 'trò chơi nhóm', 'máy gắp thú'], ARRAY['Thẻ chơi arcade', 'Combo game và nước']),
    ('utt-demo', 'karaoke-gio-hat', 'Karaoke Gió Hát', 'entertainment', 'Số 31 Nguyễn Xiển, Hạ Đình, Thanh Xuân, Hà Nội', 265, 2.40, 180000, 4.3, 178, TRUE, '10:00 – 02:00', ARRAY['karaoke', 'phòng nhóm', 'âm thanh'], ARRAY['Phòng karaoke 1 giờ', 'Đĩa trái cây theo mùa']),

    ('hust', 'pho-bo-goc-ta-quang-buu', 'Phở Bò Góc Tạ Quang Bửu', 'food', 'Số 14 Tạ Quang Bửu, Bách Khoa, Hai Bà Trưng, Hà Nội', 20, 0.25, 29000, 4.5, 267, TRUE, '06:00 – 14:00', ARRAY['phở bò', 'ăn sáng', 'giá sinh viên'], ARRAY['Phở bò tái', 'Phở bò chín', 'Quẩy giòn']),
    ('hust', 'com-ga-xoi-mo-bach-khoa', 'Cơm Gà Xối Mỡ Bách Khoa', 'food', 'Số 32 Lê Thanh Nghị, Bách Khoa, Hai Bà Trưng, Hà Nội', 100, 0.55, 49000, 4.6, 188, TRUE, '09:30 – 21:30', ARRAY['cơm gà', 'ăn trưa', 'cơm văn phòng'], ARRAY['Cơm gà xối mỡ', 'Cơm gà sốt tiêu']),
    ('hust', 'bun-cha-pho-vong', 'Bún Chả Phố Vọng', 'food', 'Số 21 Phố Vọng, Đồng Tâm, Hai Bà Trưng, Hà Nội', 150, 1.15, 100000, 4.7, 331, TRUE, '10:00 – 21:00', ARRAY['bún chả', 'nướng than hoa', 'ăn trưa'], ARRAY['Bún chả đặc biệt', 'Nem cua bể']),
    ('hust', 'lau-nuong-bep-than-dai-co-viet', 'Lẩu Nướng Bếp Than Đại Cồ Việt', 'food', 'Số 81 Đại Cồ Việt, Bách Khoa, Hai Bà Trưng, Hà Nội', 180, 1.60, 175000, 4.6, 409, TRUE, '11:00 – 23:00', ARRAY['lẩu nướng', 'đi nhóm', 'đặt bàn'], ARRAY['Set nướng bò', 'Lẩu kim chi hải sản', 'Nấm theo mùa']),
    ('hust', 'ca-phe-bac-xiu-lab', 'Cà Phê Bạc Xỉu Lab', 'cafe', 'Số 8 Trần Đại Nghĩa, Bách Khoa, Hai Bà Trưng, Hà Nội', 60, 0.40, 22000, 4.3, 96, TRUE, '07:00 – 22:00', ARRAY['bạc xỉu', 'cà phê mang đi', 'giá sinh viên'], ARRAY['Bạc xỉu đá', 'Cà phê sữa đá']),
    ('hust', 'tra-sua-moc-nhien-le-thanh-nghi', 'Trà Sữa Mộc Nhiên Lê Thanh Nghị', 'cafe', 'Số 67 Lê Thanh Nghị, Bách Khoa, Hai Bà Trưng, Hà Nội', 115, 0.65, 55000, 4.6, 228, TRUE, '09:00 – 22:30', ARRAY['trà sữa', 'trân châu thủ công', 'ngồi học'], ARRAY['Trà sữa ô long', 'Trà sữa khoai môn', 'Trân châu trắng']),
    ('hust', 'matcha-room-bach-khoa', 'Matcha Room Bách Khoa', 'cafe', 'Số 42 Trần Đại Nghĩa, Bách Khoa, Hai Bà Trưng, Hà Nội', 190, 0.85, 95000, 4.8, 342, TRUE, '08:00 – 22:00', ARRAY['matcha', 'bánh ngọt', 'góc yên tĩnh'], ARRAY['Matcha latte', 'Matcha kem cheese']),
    ('hust', 'cafe-san-thuong-pho-vong', 'Cà Phê Sân Thượng Phố Vọng', 'cafe', 'Số 13 Phố Vọng, Đồng Tâm, Hai Bà Trưng, Hà Nội', 155, 1.25, 170000, 4.7, 305, TRUE, '08:00 – 23:00', ARRAY['sân thượng', 'cà phê rang xay', 'ngắm phố'], ARRAY['Cà phê cold brew', 'Set bánh tart và trà']),
    ('hust', 'banh-mi-chao-cho-bach-khoa', 'Bánh Mì Chảo Chợ Bách Khoa', 'snack', 'Số 7 ngõ 40 Tạ Quang Bửu, Bách Khoa, Hai Bà Trưng, Hà Nội', 5, 0.30, 18000, 4.2, 76, TRUE, '06:30 – 13:30', ARRAY['bánh mì chảo', 'ăn sáng', 'món nóng'], ARRAY['Bánh mì chảo trứng', 'Bánh mì pate nóng']),
    ('hust', 'xoi-xeo-co-huong', 'Xôi Xéo Cô Hương', 'snack', 'Số 18 ngõ 91 Lê Thanh Nghị, Bách Khoa, Hai Bà Trưng, Hà Nội', 125, 0.70, 42000, 4.5, 164, TRUE, '06:00 – 10:30', ARRAY['xôi xéo', 'ăn sáng', 'xôi nóng'], ARRAY['Xôi xéo ruốc', 'Xôi gà nấm']),
    ('hust', 'nem-chua-ran-ngo-29', 'Nem Chua Rán Ngõ 29', 'snack', 'Số 5 ngõ 29 Đại Cồ Việt, Bách Khoa, Hai Bà Trưng, Hà Nội', 210, 1.05, 85000, 4.4, 139, TRUE, '14:00 – 23:00', ARRAY['nem chua rán', 'ăn vặt', 'ngồi nhóm'], ARRAY['Nem chua rán', 'Khoai lang lắc', 'Trà quất']),
    ('hust', 'banh-ngot-tiem-nho', 'Bánh Ngọt Tiệm Nhỏ', 'snack', 'Số 26 Tạ Quang Bửu, Bách Khoa, Hai Bà Trưng, Hà Nội', 25, 1.45, 160000, 4.8, 291, TRUE, '08:00 – 21:30', ARRAY['bánh ngọt', 'bánh thủ công', 'mang đi'], ARRAY['Bánh mousse chanh dây', 'Tart trứng nướng']),
    ('hust', 'san-bong-ro-kim-lien', 'Sân Bóng Rổ Kim Liên', 'recreation', 'Số 6 Đặng Văn Ngữ, Trung Tự, Đống Đa, Hà Nội', 225, 1.85, 28000, 4.3, 121, TRUE, '05:30 – 22:00', ARRAY['bóng rổ', 'sân ngoài trời', 'đặt sân'], ARRAY['Vé sân bóng rổ', 'Thuê bóng']),
    ('hust', 'bi-a-ba-dinh-le-thanh-nghi', 'Bi-a Ba Đình Lê Thanh Nghị', 'recreation', 'Số 102 Lê Thanh Nghị, Bách Khoa, Hai Bà Trưng, Hà Nội', 135, 0.95, 68000, 4.4, 189, TRUE, '09:00 – 01:00', ARRAY['bi-a', 'đi nhóm', 'phòng máy lạnh'], ARRAY['Bàn bi-a 1 giờ', 'Nước chanh tươi']),
    ('hust', 'san-cau-long-bach-mai', 'Sân Cầu Lông Bạch Mai', 'recreation', 'Số 53 Bạch Mai, Bạch Mai, Hai Bà Trưng, Hà Nội', 170, 1.30, 120000, 4.5, 237, TRUE, '05:00 – 23:00', ARRAY['cầu lông', 'thuê sân', 'thuê vợt'], ARRAY['Sân cầu lông 1 giờ', 'Thuê vợt']),
    ('hust', 'bowling-cong-vien-thong-nhat', 'Bowling Công Viên Thống Nhất', 'recreation', 'Số 79 Giải Phóng, Phương Liên, Đống Đa, Hà Nội', 205, 2.25, 180000, 4.8, 467, TRUE, '10:00 – 22:30', ARRAY['bowling', 'vui chơi cuối tuần', 'đi nhóm'], ARRAY['Game bowling tiêu chuẩn', 'Thuê giày chơi bowling']),
    ('hust', 'rap-chieu-phim-ruby-bach-khoa', 'Rạp Chiếu Phim Ruby Bách Khoa', 'entertainment', 'Số 24 Đại Cồ Việt, Bách Khoa, Hai Bà Trưng, Hà Nội', 160, 0.50, 25000, 4.4, 386, TRUE, '09:00 – 23:30', ARRAY['vé sinh viên', 'phim mới', 'suất tối'], ARRAY['Vé phim sinh viên', 'Bắp rang caramel']),
    ('hust', 'phong-game-pixel-lab', 'Phòng Game Pixel Lab', 'entertainment', 'Số 15 ngõ 121 Đại Cồ Việt, Bách Khoa, Hai Bà Trưng, Hà Nội', 10, 2.20, 49000, 4.5, 215, TRUE, '09:00 – 02:00', ARRAY['game thùng', 'máy console', 'đi nhóm'], ARRAY['Thẻ chơi arcade', 'Giờ chơi console']),
    ('hust', 'karaoke-giai-dieu-tran-dai-nghia', 'Karaoke Giai Điệu Trần Đại Nghĩa', 'entertainment', 'Số 48 Trần Đại Nghĩa, Bách Khoa, Hai Bà Trưng, Hà Nội', 190, 1.00, 95000, 4.3, 184, TRUE, '10:00 – 02:00', ARRAY['karaoke', 'phòng nhỏ', 'hát nhóm'], ARRAY['Phòng karaoke 1 giờ', 'Trái cây theo mùa']),
    ('hust', 'bowling-dai-co-viet', 'Bowling Đại Cồ Việt', 'entertainment', 'Số 65 Đại Cồ Việt, Bách Khoa, Hai Bà Trưng, Hà Nội', 175, 1.35, 165000, 4.7, 337, TRUE, '10:00 – 23:00', ARRAY['bowling', 'giải trí nhóm', 'đặt lane'], ARRAY['Một game bowling', 'Thuê giày bowling']),

    ('neu', 'bun-rieu-co-ly-giai-phong', 'Bún Riêu Cô Lý Giải Phóng', 'food', 'Số 221 Giải Phóng, Đồng Tâm, Hai Bà Trưng, Hà Nội', 10, 0.20, 29000, 4.6, 303, TRUE, '06:00 – 14:00', ARRAY['bún riêu', 'ăn sáng', 'nước dùng cua'], ARRAY['Bún riêu đầy đủ', 'Bún riêu giò tai', 'Quẩy nóng']),
    ('neu', 'com-tam-suon-nuong-pho-vong', 'Cơm Tấm Sườn Nướng Phố Vọng', 'food', 'Số 44 Phố Vọng, Đồng Tâm, Hai Bà Trưng, Hà Nội', 85, 0.50, 49000, 4.5, 214, TRUE, '09:30 – 21:00', ARRAY['cơm tấm', 'sườn nướng', 'ăn trưa'], ARRAY['Cơm tấm sườn bì', 'Cơm tấm sườn trứng']),
    ('neu', 'bo-ne-bep-hong-dai-co-viet', 'Bò Né Bếp Hồng Đại Cồ Việt', 'food', 'Số 126 Đại Cồ Việt, Bách Khoa, Hai Bà Trưng, Hà Nội', 130, 1.05, 100000, 4.7, 372, TRUE, '06:30 – 21:00', ARRAY['bò né', 'bánh mì nóng', 'ăn sáng'], ARRAY['Bò né trứng ốp la', 'Bò né sốt tiêu đen']),
    ('neu', 'lau-thai-chua-cay-bach-mai', 'Lẩu Thái Chua Cay Bạch Mai', 'food', 'Số 88 Bạch Mai, Bạch Mai, Hai Bà Trưng, Hà Nội', 170, 1.45, 175000, 4.8, 485, TRUE, '11:00 – 23:00', ARRAY['lẩu thái', 'đi nhóm', 'đặt bàn'], ARRAY['Lẩu Thái hải sản', 'Ba chỉ bò Mỹ', 'Rau nấm tổng hợp']),
    ('neu', 'ca-phe-mang-di-giai-phong', 'Cà Phê Mang Đi Giải Phóng', 'cafe', 'Số 193 Giải Phóng, Đồng Tâm, Hai Bà Trưng, Hà Nội', 5, 0.30, 22000, 4.2, 83, TRUE, '06:30 – 20:30', ARRAY['cà phê mang đi', 'bạc xỉu', 'mở sớm'], ARRAY['Cà phê sữa đá', 'Bạc xỉu nóng']),
    ('neu', 'tra-sua-nha-la-pho-vong', 'Trà Sữa Nhà Lá Phố Vọng', 'cafe', 'Số 28 Phố Vọng, Đồng Tâm, Hai Bà Trưng, Hà Nội', 75, 0.55, 55000, 4.5, 197, TRUE, '09:00 – 22:00', ARRAY['trà sữa', 'trân châu', 'ngồi nhóm'], ARRAY['Trà sữa đường đen', 'Trà sữa ô long']),
    ('neu', 'matcha-keo-ngot-bach-mai', 'Matcha Kẹo Ngọt Bạch Mai', 'cafe', 'Số 115 Bạch Mai, Bạch Mai, Hai Bà Trưng, Hà Nội', 155, 1.35, 95000, 4.7, 266, TRUE, '08:30 – 22:00', ARRAY['matcha', 'bánh mochi', 'góc chụp ảnh'], ARRAY['Matcha latte kem mặn', 'Mochi matcha']),
    ('neu', 'cafe-hoc-bai-vong', 'Cà Phê Học Bài Phố Vọng', 'cafe', 'Số 72 Phố Vọng, Đồng Tâm, Hai Bà Trưng, Hà Nội', 95, 1.10, 170000, 4.8, 441, TRUE, '07:00 – 23:00', ARRAY['học bài', 'ổ điện', 'cà phê rang xay'], ARRAY['Cà phê cold brew', 'Set bánh mì bơ tỏi và trà']),
    ('neu', 'banh-cuon-nong-ngo-giai-phong', 'Bánh Cuốn Nóng Ngõ Giải Phóng', 'snack', 'Số 4 ngõ 205 Giải Phóng, Đồng Tâm, Hai Bà Trưng, Hà Nội', 350, 0.35, 18000, 4.4, 144, TRUE, '06:00 – 11:00', ARRAY['bánh cuốn', 'ăn sáng', 'làm tại chỗ'], ARRAY['Bánh cuốn nhân thịt', 'Chả quế nóng']),
    ('neu', 'sua-chua-hoa-qua-ba-trieu', 'Sữa Chua Hoa Quả Bà Triệu', 'snack', 'Số 156 Bạch Mai, Bạch Mai, Hai Bà Trưng, Hà Nội', 230, 1.65, 42000, 4.5, 176, TRUE, '09:00 – 22:00', ARRAY['sữa chua', 'hoa quả tươi', 'ăn xế'], ARRAY['Sữa chua nếp cẩm', 'Sữa chua hoa quả']),
    ('neu', 'nem-lui-nguyen-an-ninh', 'Nem Lụi Nguyễn An Ninh', 'snack', 'Số 39 Nguyễn An Ninh, Tương Mai, Hoàng Mai, Hà Nội', 165, 1.85, 85000, 4.6, 209, TRUE, '15:00 – 22:30', ARRAY['nem lụi', 'bánh tráng', 'đồ cuốn'], ARRAY['Nem lụi nướng', 'Bánh tráng cuốn thịt nướng']),
    ('neu', 'che-buoi-co-thom', 'Chè Bưởi Cô Thơm', 'snack', 'Số 13 Trần Đại Nghĩa, Đồng Tâm, Hai Bà Trưng, Hà Nội', 55, 1.15, 160000, 4.7, 325, TRUE, '10:00 – 22:00', ARRAY['chè bưởi', 'chè truyền thống', 'tráng miệng'], ARRAY['Chè bưởi cốt dừa', 'Chè khúc bạch']),
    ('neu', 'san-cau-long-tuong-mai', 'Sân Cầu Lông Tương Mai', 'recreation', 'Số 8 Nguyễn Đức Cảnh, Tương Mai, Hoàng Mai, Hà Nội', 145, 1.80, 28000, 4.3, 132, TRUE, '05:30 – 22:00', ARRAY['cầu lông', 'đặt sân', 'vận động'], ARRAY['Sân cầu lông 1 giờ', 'Thuê vợt']),
    ('neu', 'bi-a-anh-sang-dai-co-viet', 'Bi-a Ánh Sáng Đại Cồ Việt', 'recreation', 'Số 98 Đại Cồ Việt, Bách Khoa, Hai Bà Trưng, Hà Nội', 125, 1.00, 68000, 4.5, 243, TRUE, '09:00 – 01:00', ARRAY['bi-a', 'bàn tiêu chuẩn', 'đi nhóm'], ARRAY['Giờ chơi bi-a', 'Nước suối']),
    ('neu', 'bowling-trung-tam-hai-ba-trung', 'Bowling Trung Tâm Hai Bà Trưng', 'recreation', 'Số 18 Lê Đại Hành, Lê Đại Hành, Hai Bà Trưng, Hà Nội', 205, 2.20, 120000, 4.6, 371, TRUE, '10:00 – 22:30', ARRAY['bowling', 'đặt lane', 'cuối tuần'], ARRAY['Một game bowling', 'Thuê giày']),
    ('neu', 'leo-tuong-the-thao-phuong-mai', 'Leo Tường Thể Thao Phương Mai', 'recreation', 'Số 5 Phương Mai, Phương Mai, Đống Đa, Hà Nội', 330, 2.35, 180000, 4.8, 418, TRUE, '09:00 – 21:00', ARRAY['leo tường', 'thể thao trong nhà', 'có hướng dẫn'], ARRAY['Vé leo tường cơ bản', 'Thuê giày leo núi']),
    ('neu', 'rap-phim-giai-phong', 'Rạp Phim Giải Phóng', 'entertainment', 'Số 175 Giải Phóng, Đồng Tâm, Hai Bà Trưng, Hà Nội', 350, 0.45, 25000, 4.3, 422, TRUE, '09:00 – 23:30', ARRAY['phim mới', 'vé sinh viên', 'suất tối'], ARRAY['Vé phim ngày thường', 'Bắp rang bơ']),
    ('neu', 'karaoke-am-vang-bach-mai', 'Karaoke Âm Vang Bạch Mai', 'entertainment', 'Số 102 Bạch Mai, Bạch Mai, Hai Bà Trưng, Hà Nội', 160, 1.40, 49000, 4.4, 238, TRUE, '10:00 – 02:00', ARRAY['karaoke', 'phòng nhỏ', 'hát nhóm'], ARRAY['Phòng karaoke 1 giờ', 'Nước trái cây']),
    ('neu', 'phong-game-console-minh-khai', 'Phòng Game Console Minh Khai', 'entertainment', 'Số 67 Minh Khai, Vĩnh Tuy, Hai Bà Trưng, Hà Nội', 135, 2.40, 95000, 4.5, 284, TRUE, '09:00 – 01:00', ARRAY['máy console', 'game đối kháng', 'đi nhóm'], ARRAY['Giờ chơi console', 'Thẻ game arcade']),
    ('neu', 'bowling-cong-vien-thong-nhat-neu', 'Bowling Công Viên Thống Nhất NEU', 'entertainment', 'Số 42 Lê Duẩn, Phương Liên, Đống Đa, Hà Nội', 245, 2.15, 165000, 4.7, 358, TRUE, '10:00 – 22:00', ARRAY['bowling', 'giải trí', 'đặt lane'], ARRAY['Game bowling', 'Thuê giày bowling']),

    ('thuong-mai', 'pho-ga-ngo-ho-tung-mau', 'Phở Gà Ngõ Hồ Tùng Mậu', 'food', 'Số 91 Hồ Tùng Mậu, Mai Dịch, Cầu Giấy, Hà Nội', 15, 0.25, 29000, 4.5, 256, TRUE, '06:00 – 14:00', ARRAY['phở gà', 'ăn sáng', 'nước dùng thanh'], ARRAY['Phở gà ta', 'Phở gà trộn', 'Quẩy nóng']),
    ('thuong-mai', 'com-rang-dua-bo-mai-dich', 'Cơm Rang Dưa Bò Mai Dịch', 'food', 'Số 20 Doãn Kế Thiện, Mai Dịch, Cầu Giấy, Hà Nội', 225, 0.45, 49000, 4.6, 203, TRUE, '09:00 – 21:30', ARRAY['cơm rang', 'dưa bò', 'ăn trưa'], ARRAY['Cơm rang dưa bò', 'Cơm rang gà xé']),
    ('thuong-mai', 'bun-ca-la-vong-cau-dien', 'Bún Cá La Vọng Cầu Diễn', 'food', 'Số 18 Cầu Diễn, Phúc Diễn, Bắc Từ Liêm, Hà Nội', 300, 1.55, 100000, 4.7, 347, TRUE, '09:30 – 21:00', ARRAY['bún cá', 'cá chiên', 'rau theo mùa'], ARRAY['Bún cá rô phi', 'Bún cá đặc biệt']),
    ('thuong-mai', 'nuong-ngoi-doan-ke-thien', 'Nướng Ngói Đoàn Kế Thiện', 'food', 'Số 63 Đoàn Kế Thiện, Mai Dịch, Cầu Giấy, Hà Nội', 180, 0.95, 175000, 4.8, 463, TRUE, '11:00 – 23:00', ARRAY['nướng ngói', 'đi nhóm', 'đặt bàn'], ARRAY['Ba chỉ bò nướng ngói', 'Set nướng tổng hợp', 'Kim chi nhà làm']),
    ('thuong-mai', 'ca-phe-muoi-nho-xuan-thuy', 'Cà Phê Muối Nhỏ Xuân Thủy', 'cafe', 'Số 42 Xuân Thủy, Dịch Vọng Hậu, Cầu Giấy, Hà Nội', 35, 0.40, 22000, 4.4, 117, TRUE, '07:00 – 22:00', ARRAY['cà phê muối', 'mang đi', 'mở sớm'], ARRAY['Cà phê muối', 'Bạc xỉu']),
    ('thuong-mai', 'tra-sua-tiem-trang-mai-dich', 'Trà Sữa Tiệm Trăng Mai Dịch', 'cafe', 'Số 57 Doãn Kế Thiện, Mai Dịch, Cầu Giấy, Hà Nội', 200, 0.65, 55000, 4.6, 219, TRUE, '09:00 – 22:30', ARRAY['trà sữa', 'trân châu', 'ngồi học'], ARRAY['Trà sữa trân châu đen', 'Trà ô long kem sữa']),
    ('thuong-mai', 'matcha-mori-ho-tung-mau', 'Matcha Mori Hồ Tùng Mậu', 'cafe', 'Số 108 Hồ Tùng Mậu, Mai Dịch, Cầu Giấy, Hà Nội', 25, 0.85, 95000, 4.8, 312, TRUE, '08:00 – 22:00', ARRAY['matcha', 'bánh mochi', 'góc yên tĩnh'], ARRAY['Matcha latte', 'Mochi trà xanh']),
    ('thuong-mai', 'cafe-ban-cong-pham-hung', 'Cà Phê Ban Công Phạm Hùng', 'cafe', 'Số 9 Phạm Hùng, Mỹ Đình 2, Nam Từ Liêm, Hà Nội', 245, 1.95, 170000, 4.7, 388, TRUE, '07:30 – 23:00', ARRAY['ban công', 'cà phê đặc sản', 'ngắm phố'], ARRAY['Cold brew cam', 'Set bánh croissant và latte']),
    ('thuong-mai', 'banh-trang-tron-ngo-68', 'Bánh Tráng Trộn Ngõ 68', 'snack', 'Số 6 ngõ 68 Cầu Giấy, Quan Hoa, Cầu Giấy, Hà Nội', 95, 1.00, 18000, 4.3, 108, TRUE, '14:00 – 22:00', ARRAY['bánh tráng trộn', 'ăn vặt', 'xoài xanh'], ARRAY['Bánh tráng trộn bò khô', 'Bánh tráng cuốn bơ']),
    ('thuong-mai', 'nem-nuong-nha-trang-mai-dich', 'Nem Nướng Nha Trang Mai Dịch', 'snack', 'Số 25 Trần Vĩ, Mai Dịch, Cầu Giấy, Hà Nội', 210, 0.90, 42000, 4.5, 175, TRUE, '10:00 – 22:00', ARRAY['nem nướng', 'đồ cuốn', 'nước chấm nhà làm'], ARRAY['Nem nướng phần nhỏ', 'Bánh tráng cuốn nem']),
    ('thuong-mai', 'oc-luoc-ba-hoa-cau-giay', 'Ốc Luộc Bà Hoa Cầu Giấy', 'snack', 'Số 74 Trần Bình, Mai Dịch, Cầu Giấy, Hà Nội', 230, 1.15, 85000, 4.6, 254, TRUE, '16:00 – 23:00', ARRAY['ốc luộc', 'ăn tối', 'ngồi vỉa hè'], ARRAY['Ốc mít luộc', 'Ngao hấp sả', 'Sung muối']),
    ('thuong-mai', 'banh-ngot-lua-nho-nguyen-hoang', 'Bánh Ngọt Lúa Nhỏ Nguyễn Hoàng', 'snack', 'Số 21 Nguyễn Hoàng, Mỹ Đình 2, Nam Từ Liêm, Hà Nội', 260, 2.15, 160000, 4.8, 301, TRUE, '08:00 – 21:30', ARRAY['bánh ngọt', 'bánh thủ công', 'đặt mang đi'], ARRAY['Tart chanh vàng', 'Bánh mousse dâu']),
    ('thuong-mai', 'san-bong-da-mini-tran-binh', 'Sân Bóng Đá Mini Trần Bình', 'recreation', 'Số 55 Trần Bình, Mai Dịch, Cầu Giấy, Hà Nội', 215, 0.80, 28000, 4.4, 164, TRUE, '05:30 – 23:00', ARRAY['bóng đá mini', 'đặt sân', 'đi nhóm'], ARRAY['Sân bóng 1 giờ', 'Thuê bóng đá']),
    ('thuong-mai', 'bi-a-pham-van-dong', 'Bi-a Phạm Văn Đồng', 'recreation', 'Số 101 Phạm Văn Đồng, Mai Dịch, Cầu Giấy, Hà Nội', 330, 1.45, 68000, 4.5, 193, TRUE, '09:00 – 01:00', ARRAY['bi-a', 'bàn tiêu chuẩn', 'đi nhóm'], ARRAY['Bàn bi-a 1 giờ', 'Nước ngọt']),
    ('thuong-mai', 'san-cau-long-doan-ke-thien', 'Sân Cầu Lông Đoàn Kế Thiện', 'recreation', 'Số 17 Đoàn Kế Thiện, Mai Dịch, Cầu Giấy, Hà Nội', 165, 0.70, 120000, 4.6, 267, TRUE, '05:00 – 22:30', ARRAY['cầu lông', 'đặt sân', 'thuê vợt'], ARRAY['Sân cầu lông 1 giờ', 'Thuê vợt và cầu']),
    ('thuong-mai', 'bowling-my-dinh', 'Bowling Mỹ Đình', 'recreation', 'Số 8 Lê Đức Thọ, Mỹ Đình 2, Nam Từ Liêm, Hà Nội', 250, 2.30, 180000, 4.8, 436, TRUE, '10:00 – 23:00', ARRAY['bowling', 'đặt lane', 'đi nhóm'], ARRAY['Một game bowling', 'Thuê giày chơi']),
    ('thuong-mai', 'rap-phim-sinh-vien-xuan-thuy', 'Rạp Phim Sinh Viên Xuân Thủy', 'entertainment', 'Số 16 Xuân Thủy, Dịch Vọng Hậu, Cầu Giấy, Hà Nội', 30, 0.55, 25000, 4.4, 391, TRUE, '09:00 – 23:30', ARRAY['vé sinh viên', 'phim mới', 'suất tối'], ARRAY['Vé phim ngày thường', 'Bắp rang bơ']),
    ('thuong-mai', 'phong-game-joystick-cau-giay', 'Phòng Game Joystick Cầu Giấy', 'entertainment', 'Số 36 Trần Thái Tông, Dịch Vọng, Cầu Giấy, Hà Nội', 45, 1.35, 49000, 4.5, 231, TRUE, '09:00 – 02:00', ARRAY['game thùng', 'máy console', 'đi nhóm'], ARRAY['Thẻ chơi arcade', 'Giờ chơi console']),
    ('thuong-mai', 'karaoke-giai-dieu-doan-ke-thien', 'Karaoke Giai Điệu Đoàn Kế Thiện', 'entertainment', 'Số 89 Doãn Kế Thiện, Mai Dịch, Cầu Giấy, Hà Nội', 185, 0.90, 95000, 4.4, 206, TRUE, '10:00 – 02:00', ARRAY['karaoke', 'phòng nhóm', 'âm thanh tốt'], ARRAY['Phòng karaoke 1 giờ', 'Nước trái cây']),
    ('thuong-mai', 'bowling-ho-tung-mau', 'Bowling Hồ Tùng Mậu', 'entertainment', 'Số 72 Hồ Tùng Mậu, Mai Dịch, Cầu Giấy, Hà Nội', 10, 1.20, 165000, 4.7, 343, TRUE, '10:00 – 23:00', ARRAY['bowling', 'giải trí cuối tuần', 'đặt lane'], ARRAY['Game bowling tiêu chuẩn', 'Thuê giày bowling']);

INSERT INTO places (
    campus_id, name, slug, category, description, address, latitude, longitude,
    avg_price, price_reference_updated_at, rating, reviews_count, is_open,
    distance_km, opening_hours, tags, source_type, moderation_status
)
SELECT campus.id, sample.name, sample.slug, sample.category,
       'Địa điểm mẫu tham khảo quanh trường; giá và giờ mở cửa cần được xác minh.',
       sample.address,
       ROUND((campus.latitude
           + sample.distance_km * COS(RADIANS(sample.bearing_degrees)) / 111.32)::numeric, 6),
       ROUND((campus.longitude
           + sample.distance_km * SIN(RADIANS(sample.bearing_degrees))
               / (111.32 * COS(RADIANS(campus.latitude))))::numeric, 6),
       sample.avg_price, CURRENT_DATE, sample.rating, sample.reviews_count,
       sample.is_open, sample.distance_km, sample.opening_hours, sample.tags,
       'seed', 'approved'
FROM unigo_seed_places AS sample
JOIN campuses AS campus ON campus.slug = sample.campus_slug
ON CONFLICT (slug) DO NOTHING;

UPDATE places AS place
SET address = sample.address,
    latitude = ROUND((campus.latitude
        + sample.distance_km * COS(RADIANS(sample.bearing_degrees)) / 111.32)::numeric, 6),
    longitude = ROUND((campus.longitude
        + sample.distance_km * SIN(RADIANS(sample.bearing_degrees))
            / (111.32 * COS(RADIANS(campus.latitude))))::numeric, 6),
    reviews_count = sample.reviews_count,
    is_open = sample.is_open,
    distance_km = sample.distance_km,
    opening_hours = sample.opening_hours
FROM unigo_seed_places AS sample
JOIN campuses AS campus ON campus.slug = sample.campus_slug
WHERE place.slug = sample.slug;

INSERT INTO place_menu_items (
    place_id, name, price, price_reference_updated_at, source_type, moderation_status
)
SELECT place.id,
       menu.name,
       ROUND(sample.avg_price * CASE menu.position
           WHEN 1 THEN 0.85
           WHEN 2 THEN 1.00
           ELSE 0.35
       END),
       CURRENT_DATE, 'seed', 'approved'
FROM unigo_seed_places AS sample
JOIN places AS place ON place.slug = sample.slug
CROSS JOIN LATERAL UNNEST(sample.menu_names) WITH ORDINALITY AS menu(name, position)
ON CONFLICT (place_id, name) DO NOTHING;

COMMIT;

SELECT campus.name AS campus,
       place.category,
       COUNT(*) AS places
FROM places AS place
JOIN campuses AS campus ON campus.id = place.campus_id
WHERE place.source_type = 'seed'
GROUP BY campus.name, place.category
ORDER BY campus.name, place.category;
