-- OpenStreetMap candidates only; source attribution: OpenStreetMap contributors (ODbL).
-- Candidate name/location are sourced from map data; current operating status is NOT verified.
-- Unavailable prices, ratings, photos, menus and activity status are intentionally NULL/omitted.
-- Verify each listing before moderation; do not treat these rows as confirmed open businesses.

BEGIN;

INSERT INTO places (
    campus_id, name, slug, category, address, latitude, longitude, distance_km,
    avg_price, price_reference_updated_at, rating, reviews_count, is_open,
    opening_hours, tags, source_type, source_url, photo_url, moderation_status
) VALUES
-- Nguồn: https://www.openstreetmap.org/node/9805222025
    ((SELECT id FROM campuses WHERE slug = 'utt-demo'), '5050 Rooftop Cafe & Pub', 'osm-node-9805222025', 'cafe', 'Tầng 7, Toà nhà Thành Đạt, 6/66A Triều Khúc, Thanh Xuân', 20.983907, 105.799815, 0.2, NULL, NULL, NULL, 0, NULL, 'Mo-Su 12:00 - 1:00', ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/node/9805222025', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/node/10098130622
    ((SELECT id FROM campuses WHERE slug = 'utt-demo'), 'Youone Hotdog', 'osm-node-10098130622', 'snack', '521H, Đường Nguyễn Trãi, Thanh Xuân, Hà Nội', 20.986858, 105.797041, 0.3, NULL, NULL, NULL, 0, NULL, 'Mo-Su 10:00-21:30', ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/node/10098130622', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/way/788134000
    ((SELECT id FROM campuses WHERE slug = 'utt-demo'), 'Sân bóng Mật Mã', 'osm-way-788134000', 'recreation', NULL, 20.981276, 105.796956, 0.3, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/way/788134000', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/node/11205745790
    ((SELECT id FROM campuses WHERE slug = 'utt-demo'), 'Phố đi bộ Carnaby 214', 'osm-node-11205745790', 'food', 'Ngõ 214 Nguyễn Xiển', 20.984544, 105.802167, 0.4, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/node/11205745790', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/node/3851718801
    ((SELECT id FROM campuses WHERE slug = 'utt-demo'), 'Supremacy', 'osm-node-3851718801', 'cafe', NULL, 20.987776, 105.796982, 0.4, NULL, NULL, NULL, 0, NULL, 'From 9 A.M to 11 P.M everyday', ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/node/3851718801', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/node/2763237579
    ((SELECT id FROM campuses WHERE slug = 'utt-demo'), 'Cà Phê Yến', 'osm-node-2763237579', 'cafe', '132, Chiến Thắng, Hà Nội', 20.979978, 105.795497, 0.5, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/node/2763237579', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/way/591303965
    ((SELECT id FROM campuses WHERE slug = 'utt-demo'), 'Sân Quần Vợt', 'osm-way-591303965', 'recreation', NULL, 20.989137, 105.798477, 0.6, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/way/591303965', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/way/37871558
    ((SELECT id FROM campuses WHERE slug = 'utt-demo'), 'Sân vận động Đại học Hà Nội', 'osm-way-37871558', 'recreation', NULL, 20.989650, 105.795706, 0.7, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/way/37871558', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/way/962108578
    ((SELECT id FROM campuses WHERE slug = 'utt-demo'), 'Vườn hoa Phụ nữ tự quản', 'osm-way-962108578', 'recreation', NULL, 20.978702, 105.795048, 0.7, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/way/962108578', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/way/691424466
    ((SELECT id FROM campuses WHERE slug = 'utt-demo'), 'Căng tin', 'osm-way-691424466', 'food', NULL, 20.989929, 105.794915, 0.7, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/way/691424466', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/node/14337516601
    ((SELECT id FROM campuses WHERE slug = 'utt-demo'), 'Dookki', 'osm-node-14337516601', 'food', NULL, 20.983934, 105.791069, 0.7, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/node/14337516601', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/node/4772143024
    ((SELECT id FROM campuses WHERE slug = 'utt-demo'), 'vân châu ( p102 e7 thanh xuân bắc)', 'osm-node-4772143024', 'food', NULL, 20.991163, 105.799139, 0.8, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/node/4772143024', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/way/675842233
    ((SELECT id FROM campuses WHERE slug = 'utt-demo'), 'Tạp Hóa Tuấn Nhung', 'osm-way-675842233', 'food', '65 Xóm Lẻ, Đường tân triều, Huyện Thanh Trì, Hà Nội', 20.979981, 105.804759, 0.8, NULL, NULL, NULL, 0, NULL, 'Mo-Su 08:00-22:00', ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/way/675842233', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/way/591023030
    ((SELECT id FROM campuses WHERE slug = 'utt-demo'), 'Vườn hoa Thanh Xuân Bắc', 'osm-way-591023030', 'recreation', NULL, 20.991336, 105.799672, 0.8, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/way/591023030', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/node/14480593151
    ((SELECT id FROM campuses WHERE slug = 'utt-demo'), 'Pi Coffee BoardGame', 'osm-node-14480593151', 'cafe', '58, Đường 19 Tháng 5, Hà Đông, Hà Nội', 20.978629, 105.792353, 0.9, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/node/14480593151', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/node/14082408501
    ((SELECT id FROM campuses WHERE slug = 'utt-demo'), 'Sân cầu lông LC300', 'osm-node-14082408501', 'recreation', NULL, 20.976247, 105.800365, 0.9, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/node/14082408501', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/node/4538467361
    ((SELECT id FROM campuses WHERE slug = 'utt-demo'), 'KFC', 'osm-node-4538467361', 'snack', 'Tòa Nhà Contrexim 8, Đường Nguyễn Trãi, Thanh Xuân, Hà Nội', 20.991387, 105.802283, 0.9, NULL, NULL, NULL, 0, NULL, 'Mo-Su 10:00-22:00', ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/node/4538467361', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/way/1237950754
    ((SELECT id FROM campuses WHERE slug = 'utt-demo'), 'Hà Thủy Cafe', 'osm-way-1237950754', 'cafe', '16BT1A, Đường 19 Tháng 5, Hà Đông, Hà Nội', 20.978758, 105.791152, 0.9, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/way/1237950754', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/node/11048792985
    ((SELECT id FROM campuses WHERE slug = 'utt-demo'), 'Bể bơi Eco Dream', 'osm-node-11048792985', 'recreation', NULL, 20.980623, 105.806697, 1.0, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/node/11048792985', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/node/7467319992
    ((SELECT id FROM campuses WHERE slug = 'utt-demo'), 'An''s Garden Cafe', 'osm-node-7467319992', 'cafe', 'Số 56BT8 KĐT Văn Quán, Hà Đông', 20.977500, 105.792222, 1.0, NULL, NULL, NULL, 0, NULL, 'Mo-Su 06:30-23:00', ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/node/7467319992', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/node/11186157294
    ((SELECT id FROM campuses WHERE slug = 'hust'), 'Nhà hàng Hải Yến Bách Khoa', 'osm-node-11186157294', 'food', NULL, 21.004870, 105.842522, 0.1, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/node/11186157294', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/node/6483376386
    ((SELECT id FROM campuses WHERE slug = 'hust'), 'Cà Phê Góc Phố', 'osm-node-6483376386', 'cafe', 'Trần Đại Nghĩa', 21.006332, 105.845685, 0.2, NULL, NULL, NULL, 0, NULL, 'Mo-Su 07:00-23:00', ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/node/6483376386', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/node/11254919074
    ((SELECT id FROM campuses WHERE slug = 'hust'), 'KOPee coffee', 'osm-node-11254919074', 'cafe', '75, Phố Trần Đại Nghĩa, Hai Bà Trưng, Hà Nội', 21.005876, 105.845829, 0.2, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/node/11254919074', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/node/11254919071
    ((SELECT id FROM campuses WHERE slug = 'hust'), 'Cafe Mộc', 'osm-node-11254919071', 'cafe', '75, Phố Trần Đại Nghĩa, Hai Bà Trưng, Hà Nội', 21.005754, 105.845859, 0.2, NULL, NULL, NULL, 0, NULL, '7:00 - 23:00', ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/node/11254919071', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/node/11254919076
    ((SELECT id FROM campuses WHERE slug = 'hust'), 'Bún Ốc Chuối Đậu', 'osm-node-11254919076', 'food', NULL, 21.005957, 105.845838, 0.2, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/node/11254919076', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/way/1211287034
    ((SELECT id FROM campuses WHERE slug = 'hust'), 'Paris Gâteaux', 'osm-way-1211287034', 'snack', '2A, Phố Trần Đại Nghĩa, Hai Bà Trưng, Hà Nội', 21.003466, 105.844490, 0.2, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/way/1211287034', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/way/708521401
    ((SELECT id FROM campuses WHERE slug = 'hust'), 'Highlands Coffee', 'osm-way-708521401', 'cafe', 'Trần Đại Nghĩa, Hai Bà Trưng, Hà Nội', 21.004870, 105.845871, 0.2, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/way/708521401', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/way/785554942
    ((SELECT id FROM campuses WHERE slug = 'hust'), 'Sân bóng rổ KTX Bách Khoa', 'osm-way-785554942', 'recreation', NULL, 21.005847, 105.846165, 0.3, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/way/785554942', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/way/1211287036
    ((SELECT id FROM campuses WHERE slug = 'hust'), 'Mixue', 'osm-way-1211287036', 'cafe', '2A, Phố Trần Đại Nghĩa, Hai Bà Trưng, Hà Nội', 21.003216, 105.844499, 0.3, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/way/1211287036', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/node/11830396516
    ((SELECT id FROM campuses WHERE slug = 'hust'), 'Nhà ăn sinh viên quốc tế', 'osm-node-11830396516', 'food', NULL, 21.005433, 105.846409, 0.3, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/node/11830396516', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/way/1253898522
    ((SELECT id FROM campuses WHERE slug = 'hust'), 'Căng-tin', 'osm-way-1253898522', 'snack', NULL, 21.002851, 105.843237, 0.3, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/way/1253898522', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/node/9669902669
    ((SELECT id FROM campuses WHERE slug = 'hust'), 'The Sipping Bar', 'osm-node-9669902669', 'cafe', 'Đường Đại Cồ Việt, Hai Bà Trưng, Hà Nội', 21.008409, 105.844919, 0.3, NULL, NULL, NULL, 0, NULL, 'Mo-Su 09:00-21:30', ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/node/9669902669', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/node/11187188351
    ((SELECT id FROM campuses WHERE slug = 'hust'), 'Highlands Coffee', 'osm-node-11187188351', 'cafe', NULL, 21.006944, 105.840536, 0.4, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/node/11187188351', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/way/1219506439
    ((SELECT id FROM campuses WHERE slug = 'hust'), 'Căng tin B5-9', 'osm-way-1219506439', 'food', NULL, 21.006254, 105.847103, 0.4, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/way/1219506439', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/way/824889327
    ((SELECT id FROM campuses WHERE slug = 'hust'), 'Nhà ăn A1-5', 'osm-way-824889327', 'food', '15, Phố Tạ Quang Bửu', 21.004369, 105.847571, 0.4, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/way/824889327', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/way/36732332
    ((SELECT id FROM campuses WHERE slug = 'hust'), 'Bể bơi Bách Khoa', 'osm-way-36732332', 'recreation', NULL, 21.003488, 105.847165, 0.4, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/way/36732332', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/node/9961839403
    ((SELECT id FROM campuses WHERE slug = 'hust'), 'The Coffee House', 'osm-node-9961839403', 'cafe', NULL, 21.003495, 105.847931, 0.5, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/node/9961839403', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/node/12969157885
    ((SELECT id FROM campuses WHERE slug = 'hust'), 'Tak Coffee', 'osm-node-12969157885', 'cafe', '7, Phố Đào Duy Anh', 21.007503, 105.839154, 0.5, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/node/12969157885', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/way/1040765169
    ((SELECT id FROM campuses WHERE slug = 'hust'), 'Nhà hàng Hoa Sen 3', 'osm-way-1040765169', 'food', NULL, 21.007776, 105.839237, 0.5, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/way/1040765169', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/way/839899602
    ((SELECT id FROM campuses WHERE slug = 'hust'), 'Vườn hoa Kim Liên', 'osm-way-839899602', 'recreation', NULL, 21.008118, 105.839229, 0.5, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/way/839899602', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/way/770336406
    ((SELECT id FROM campuses WHERE slug = 'neu'), 'Vườn hoa Đại học Kinh tế Quốc dân', 'osm-way-770336406', 'recreation', NULL, 20.999496, 105.844316, 0.1, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/way/770336406', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/node/11655877370
    ((SELECT id FROM campuses WHERE slug = 'neu'), 'Sân Bóng chuyền', 'osm-node-11655877370', 'recreation', NULL, 21.000502, 105.843994, 0.1, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/node/11655877370', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/node/11655877372
    ((SELECT id FROM campuses WHERE slug = 'neu'), 'Căng-tin', 'osm-node-11655877372', 'snack', NULL, 21.000456, 105.844393, 0.1, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/node/11655877372', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/node/11655877371
    ((SELECT id FROM campuses WHERE slug = 'neu'), 'Cầu lông & Bóng bàn', 'osm-node-11655877371', 'recreation', NULL, 21.000784, 105.844028, 0.1, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/node/11655877371', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/node/11655877369
    ((SELECT id FROM campuses WHERE slug = 'neu'), 'Sân Bóng rổ', 'osm-node-11655877369', 'recreation', NULL, 21.000436, 105.844663, 0.1, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/node/11655877369', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/node/6658017286
    ((SELECT id FROM campuses WHERE slug = 'neu'), 'ToCoToCo', 'osm-node-6658017286', 'food', '66, Phố Trần Đại Nghĩa', 21.001054, 105.845216, 0.2, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/node/6658017286', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/node/7056055208
    ((SELECT id FROM campuses WHERE slug = 'neu'), 'The Coffee House', 'osm-node-7056055208', 'cafe', '159, Trần Đại Nghĩa, Hai Ba Trung, Ha Noi', 21.001154, 105.845362, 0.2, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/node/7056055208', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/node/13617030701
    ((SELECT id FROM campuses WHERE slug = 'neu'), 'Katinat', 'osm-node-13617030701', 'cafe', '59,67, Phố Lê Thanh Nghị', 21.001687, 105.844943, 0.3, NULL, NULL, NULL, 0, NULL, 'Mo-Su 07:00-22:30', ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/node/13617030701', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/node/10098130621
    ((SELECT id FROM campuses WHERE slug = 'neu'), 'Youone Hotdog', 'osm-node-10098130621', 'snack', '7, Ngõ 94 Trần Đại Nghĩa, Hai Bà Trưng, Hà Nội', 20.997959, 105.845486, 0.3, NULL, NULL, NULL, 0, NULL, 'Mo-Su 10:00-21:30', ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/node/10098130621', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/way/708550660
    ((SELECT id FROM campuses WHERE slug = 'neu'), 'Kombo', 'osm-way-708550660', 'food', 'Phố Trần Đại Nghĩa', 21.002183, 105.844603, 0.3, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/way/708550660', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/node/6224015609
    ((SELECT id FROM campuses WHERE slug = 'neu'), 'Lotteria', 'osm-node-6224015609', 'snack', NULL, 21.001967, 105.845234, 0.3, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/node/6224015609', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/node/6657842582
    ((SELECT id FROM campuses WHERE slug = 'neu'), 'Cà Phê Maxx', 'osm-node-6657842582', 'cafe', 'Trần Đại Nghĩa', 21.002356, 105.844908, 0.3, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/node/6657842582', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/node/6658026112
    ((SELECT id FROM campuses WHERE slug = 'neu'), 'KFC', 'osm-node-6658026112', 'snack', 'Phố Trần Đại Nghĩa', 20.997738, 105.845782, 0.3, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/node/6658026112', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/node/11335544623
    ((SELECT id FROM campuses WHERE slug = 'neu'), 'Popeyes', 'osm-node-11335544623', 'snack', '104, Phố Lê Thanh Nghị, Hai Bà Trưng, Hà Nội', 21.001997, 105.846304, 0.4, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/node/11335544623', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/node/3684899299
    ((SELECT id FROM campuses WHERE slug = 'neu'), 'Quán Thị Mẹt', 'osm-node-3684899299', 'food', '23, Trần Đại Nghĩa, Trương ĐỊnh, Hà nội', 20.996978, 105.845967, 0.4, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/node/3684899299', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/node/5662890235
    ((SELECT id FROM campuses WHERE slug = 'neu'), 'Quán Vịt Phúc', 'osm-node-5662890235', 'food', NULL, 20.996802, 105.846038, 0.4, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/node/5662890235', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/node/11101248744
    ((SELECT id FROM campuses WHERE slug = 'neu'), 'Quán thịt chó', 'osm-node-11101248744', 'food', 'Ngõ 229 Phố Vọng', 20.995898, 105.844078, 0.4, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/node/11101248744', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/node/9931536195
    ((SELECT id FROM campuses WHERE slug = 'neu'), 'Tuhu Bread', 'osm-node-9931536195', 'snack', '377, Đường Giải Phóng', 20.996040, 105.841452, 0.5, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/node/9931536195', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/way/947595779
    ((SELECT id FROM campuses WHERE slug = 'neu'), 'Sân vận động Bách Khoa', 'osm-way-947595779', 'recreation', NULL, 21.002255, 105.847486, 0.5, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/way/947595779', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/node/8163615939
    ((SELECT id FROM campuses WHERE slug = 'neu'), 'Cà Phê Tùng', 'osm-node-8163615939', 'cafe', '64, Ngõ 102 Trường Chinh, Đống Đa, Hà Nội', 21.000839, 105.837646, 0.6, NULL, NULL, NULL, 0, NULL, '24/7', ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/node/8163615939', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/node/5485653510
    ((SELECT id FROM campuses WHERE slug = 'thuong-mai'), 'Cà Phê Sách', 'osm-node-5485653510', 'cafe', NULL, 21.038306, 105.774715, 0.2, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/node/5485653510', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/node/5485791237
    ((SELECT id FROM campuses WHERE slug = 'thuong-mai'), 'Royaltea', 'osm-node-5485791237', 'cafe', NULL, 21.036902, 105.777563, 0.3, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/node/5485791237', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/node/5485791236
    ((SELECT id FROM campuses WHERE slug = 'thuong-mai'), 'Tocotoco', 'osm-node-5485791236', 'cafe', 'Đường Hồ Tùng Mậu, Cầu Giấy, Hà Nội', 21.036895, 105.777630, 0.3, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/node/5485791236', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/way/570571770
    ((SELECT id FROM campuses WHERE slug = 'thuong-mai'), 'Nhà hát Ca múa nhạc Quân đội', 'osm-way-570571770', 'entertainment', 'Đường Hồ Tùng Mậu, Cầu Giấy, Hà Nội', 21.038870, 105.773284, 0.3, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/way/570571770', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/node/5485664399
    ((SELECT id FROM campuses WHERE slug = 'thuong-mai'), 'Cà Phê Maxx', 'osm-node-5485664399', 'cafe', '1, Lê Đức Thọ, Nam Từ Liêm, Hà Nội', 21.037783, 105.772169, 0.3, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/node/5485664399', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/way/1469977950
    ((SELECT id FROM campuses WHERE slug = 'thuong-mai'), 'Nhà hát Kịch nói Quân đội', 'osm-way-1469977950', 'entertainment', 'Ngõ 65 Phố Mai Dịch', 21.039414, 105.773770, 0.4, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/way/1469977950', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/node/6670499436
    ((SELECT id FROM campuses WHERE slug = 'thuong-mai'), 'Cà Phê Erato', 'osm-node-6670499436', 'cafe', '8, Phố Trần Vỹ', 21.038824, 105.772449, 0.4, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/node/6670499436', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/node/5485825582
    ((SELECT id FROM campuses WHERE slug = 'thuong-mai'), 'Nhà Hàng Lẩu Bà Téo', 'osm-node-5485825582', 'food', NULL, 21.039421, 105.772681, 0.4, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/node/5485825582', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/node/5485739807
    ((SELECT id FROM campuses WHERE slug = 'thuong-mai'), 'Nha Hang Nhat Nuong', 'osm-node-5485739807', 'food', '90, Trần Vỹ, Cầu Giấy, Hà Nội', 21.039554, 105.772734, 0.4, NULL, NULL, NULL, 0, NULL, 'Mo-Su 10:00-22:00', ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/node/5485739807', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/node/5485832236
    ((SELECT id FROM campuses WHERE slug = 'thuong-mai'), 'Trà Sữa BoBaBop', 'osm-node-5485832236', 'cafe', '6, Đường Hồ Tùng Mậu, Cầu Giấy, Hà Nội', 21.036779, 105.779372, 0.4, NULL, NULL, NULL, 0, NULL, 'Mo-Su 08:00-23:00', ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/node/5485832236', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/node/7690438058
    ((SELECT id FROM campuses WHERE slug = 'thuong-mai'), 'Phở Thái Tử', 'osm-node-7690438058', 'food', '20x5, Phố Dương Khuê, Từ Liêm, Hanoi', 21.033463, 105.772312, 0.4, NULL, NULL, NULL, 0, NULL, 'Mo-Su 05:00-11:00', ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/node/7690438058', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/node/7056055213
    ((SELECT id FROM campuses WHERE slug = 'thuong-mai'), 'The Coffee House', 'osm-node-7056055213', 'cafe', '2, Hồ Tùng Mậu, Cau Giay, Ha Noi', 21.037220, 105.779767, 0.5, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/node/7056055213', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/node/11045944747
    ((SELECT id FROM campuses WHERE slug = 'thuong-mai'), 'Nhà Hàng CEMBEER', 'osm-node-11045944747', 'food', '5, Ngõ 76 Mai Dịch, Cầu Giấy, Hà Nội', 21.041116, 105.775283, 0.5, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/node/11045944747', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/node/4806864570
    ((SELECT id FROM campuses WHERE slug = 'thuong-mai'), 'Cà Phê Financial', 'osm-node-4806864570', 'cafe', '70, Trần Vỹ, Cầu Giấy, Hà Nội', 21.040898, 105.773143, 0.5, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/node/4806864570', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/node/6670760408
    ((SELECT id FROM campuses WHERE slug = 'thuong-mai'), 'Cà Phê 102', 'osm-node-6670760408', 'cafe', '102, Phố Trần Vỹ', 21.041720, 105.773468, 0.6, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/node/6670760408', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/node/5485651792
    ((SELECT id FROM campuses WHERE slug = 'thuong-mai'), 'Highlands Coffee', 'osm-node-5485651792', 'cafe', '21, Đường Lê Đức Thọ, Từ Liêm, Hà Nội', 21.033569, 105.770119, 0.6, NULL, NULL, NULL, 0, NULL, 'Mo-Su 07:00-23:00', ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/node/5485651792', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/way/1582895751
    ((SELECT id FROM campuses WHERE slug = 'thuong-mai'), 'Công viên Nghĩa trang Mai Dịch', 'osm-way-1582895751', 'recreation', NULL, 21.040906, 105.771235, 0.6, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/way/1582895751', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/way/1582895693
    ((SELECT id FROM campuses WHERE slug = 'thuong-mai'), 'Công viên Mai Dịch', 'osm-way-1582895693', 'recreation', NULL, 21.038376, 105.769154, 0.7, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/way/1582895693', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/node/5485660042
    ((SELECT id FROM campuses WHERE slug = 'thuong-mai'), 'Level Fitness - The Nine', 'osm-node-5485660042', 'recreation', '9, Đường Phạm Văn Đồng, Hà Nội', 21.040542, 105.780314, 0.7, NULL, NULL, NULL, 0, NULL, NULL, ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/node/5485660042', NULL, 'pending'),
-- Nguồn: https://www.openstreetmap.org/node/14263707685
    ((SELECT id FROM campuses WHERE slug = 'thuong-mai'), 'quán thịt bò Wagyu', 'osm-node-14263707685', 'food', 'số 07, Lô TT-03, Quận Nam Từ Liêm, Hà Nội', 21.035130, 105.768550, 0.7, NULL, NULL, NULL, 0, NULL, '9.00 - 19.00', ARRAY[]::text[], 'openstreetmap', 'https://www.openstreetmap.org/node/14263707685', NULL, 'pending')
ON CONFLICT (slug) DO NOTHING;

COMMIT;
