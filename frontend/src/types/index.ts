export type UserRole = 'student' | 'librarian' | 'admin';

export interface StudentProfile {
  id: number;
  usn: string;
  mobile_number: string;
  department_id: number;
  department_name: string | null;
  department_code: string | null;
  semester: number;
  borrowing_limit: number;
  is_restricted: boolean;
  restriction_reason: string | null;
}

export interface AuthUser {
  id: number;
  email: string;
  role: UserRole;
  full_name: string;
  is_active: boolean;
  is_demo: boolean;
  created_at: string | null;
  student_profile: StudentProfile | null;
}

export interface Department {
  id: number;
  code: string;
  name: string;
  short_name: string;
  description: string | null;
  subjects: string[];
  accent_color: string;
  book_count: number;
  available_book_count: number;
}

export interface BookCopy {
  id: number;
  copy_code: string;
  condition: string;
  status: string;
  notes: string | null;
}

export interface Book {
  id: number;
  title: string;
  author: string;
  isbn: string | null;
  publisher: string | null;
  edition: string | null;
  publication_year: number | null;
  department_id: number;
  department_code: string | null;
  department_name: string | null;
  department_short_name: string | null;
  accent_color: string;
  semester: number;
  subject: string;
  description: string;
  cover_image_url: string | null;
  shelf_number: string;
  metadata_verified: boolean;
  total_copies: number;
  available_copies: number;
  availability_status: 'available' | 'unavailable';
  conditions: string[];
  is_saved: boolean;
  is_demo: boolean;
  created_at: string | null;
  copies?: BookCopy[];
  student_active_status?: string | null;
}

export interface BorrowTransaction {
  id: number;
  status: 'pending' | 'approved' | 'issued' | 'returned' | 'rejected' | 'cancelled';
  student: {
    id: number;
    usn: string;
    full_name: string;
    email: string;
    department_code: string | null;
    semester: number;
  };
  book: {
    id: number;
    title: string;
    author: string;
    shelf_number: string;
    department_code: string | null;
    subject: string;
  };
  copy: BookCopy | null;
  requested_at: string | null;
  approved_at: string | null;
  issue_date: string | null;
  due_date: string | null;
  return_date: string | null;
  borrowing_period_days: number;
  daily_fine_rate: number;
  current_fine_amount: number;
  days_remaining: number | null;
  overdue_days: number;
  is_overdue: boolean;
  countdown_message: string | null;
  rejection_reason: string | null;
  notes: string | null;
  fine: {
    id: number;
    amount: number;
    paid_amount: number;
    waived_amount: number;
    remaining_amount: number;
    status: string;
    overdue_days: number;
  } | null;
  return_record: {
    id: number;
    actual_return_date: string;
    condition_on_return: string;
    final_fine_amount: number;
    resolution_status: string;
    resolution_notes: string | null;
    receipt_number: string;
  } | null;
  is_demo: boolean;
}

export interface FineRecord {
  id: number;
  transaction_id: number;
  book_title: string | null;
  due_date: string | null;
  return_date: string | null;
  student: {
    id: number;
    usn: string;
    full_name: string;
    email: string;
  };
  amount: number;
  paid_amount: number;
  waived_amount: number;
  remaining_amount: number;
  status: 'unpaid' | 'partial' | 'paid' | 'waived';
  overdue_days: number;
  daily_rate: number;
  waive_reason: string | null;
  payments: {
    id: number;
    amount: number;
    payment_method: string;
    reference_number: string;
    notes: string | null;
    paid_at: string;
  }[];
  is_demo: boolean;
  created_at: string;
}

export interface NotificationItem {
  id: number;
  type: string;
  title: string;
  message: string;
  channel: 'in_app' | 'email' | 'sms';
  delivery_status: string;
  delivery_detail: string | null;
  is_read: boolean;
  related_entity_type: string | null;
  related_entity_id: number | null;
  is_demo: boolean;
  created_at: string;
}

export interface Donation {
  id: number;
  donor_student_id: number | null;
  donor_name: string;
  donor_email: string;
  donor_mobile: string;
  title: string;
  author: string;
  department_id: number;
  department_code: string | null;
  department_name: string | null;
  subject: string;
  edition: string | null;
  condition: string;
  photo_url: string | null;
  is_available_for_exchange: boolean;
  status: 'pending' | 'approved' | 'rejected' | 'added_to_inventory';
  review_notes: string | null;
  linked_book_id: number | null;
  is_demo: boolean;
  created_at: string | null;
  reviewed_at: string | null;
}

export interface ExchangeRequest {
  id: number;
  requester_student_id: number;
  requester_name: string | null;
  requester_usn: string | null;
  target_donation: Donation | null;
  offered_book_title: string;
  offered_book_author: string;
  offered_book_edition: string | null;
  offered_book_condition: string;
  message: string | null;
  status: 'pending' | 'approved' | 'rejected' | 'completed';
  review_notes: string | null;
  is_demo: boolean;
  created_at: string | null;
  updated_at: string | null;
}

export interface SystemSettings {
  default_borrowing_days: number;
  daily_fine_rate: number;
  default_borrowing_limit: number;
  email_enabled: boolean;
  smtp_host: string;
  smtp_port: number;
  smtp_user: string;
  smtp_from: string;
  sms_enabled: boolean;
  sms_provider_url: string;
  sms_sender_id: string;
  email_credentials_configured: boolean;
  sms_credentials_configured: boolean;
}
