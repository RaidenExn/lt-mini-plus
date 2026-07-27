export interface ClaimHistoryChildItem {
  codeTypeName?: string;
  code_type_name?: string;
  code?: string;
  itemName?: string;
  item_name?: string;
  denialCode?: string;
  claim_denial_desc?: string;
  refusal_for_auth_reason?: string;
  conf_payer_payable?: number | string;
  auth_payer_payable?: number | string;
  ra_payer_credit?: number | string;
  ra_claim_comment?: string;
  remarks?: string;
  comments?: string;
  [key: string]: any;
}

export interface ClaimHistoryItem {
  file_id?: string | number;
  file_name?: string;
  ra_file_name?: string;
  transact_date?: string;
  ra_id_payer?: string;
  idPayer?: string;
  payment_ref?: string;
  conf_payer_payable?: number | string;
  auth_payer_payable?: number | string;
  ra_payer_credit?: number | string;
  ra_claim_comment?: string;
  remarks?: string;
  resubmission_type?: string;
  resubmission_reason?: string;
  resubmissionReason?: string;
  children?: ClaimHistoryChildItem[];
  [key: string]: any;
}
