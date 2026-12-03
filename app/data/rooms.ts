export interface RoomData {
  id: string;
  name: string;
  location: string;
  capacity: number;
  facilities: string;
  image: string;
  status: string;
  displayOrder?: number;
}

export const INITIAL_ROOMS: RoomData[] = [
  {
    id: 'ROOM-1',
    name: 'Ruang Rapat Barito',
    location: '',
    capacity: 20,
    facilities: 'Smart TV, Proyektor, AC, WiFi, Whiteboard',
    image: '/image/ruang-rapat-1.svg',
    status: 'Tersedia',
    displayOrder: 1,
  },
  {
    id: 'ROOM-2',
    name: 'Ruang Rapat Martapura',
    location: '',
    capacity: 12,
    facilities: 'TV Konferensi, AC, WiFi, Audio Mic',
    image: '/image/ruang-rapat-2.svg',
    status: 'Tersedia',
    displayOrder: 2,
  },
];
