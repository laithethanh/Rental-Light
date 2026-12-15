export interface BankOption {
  bin: string;
  name: string;
  shortName: string;
}

export const VN_BANKS: readonly BankOption[] = [
  { bin: "970436", name: "Ngân hàng TMCP Ngoại thương Việt Nam", shortName: "Vietcombank" },
  { bin: "970415", name: "Ngân hàng TMCP Công thương Việt Nam", shortName: "VietinBank" },
  { bin: "970418", name: "Ngân hàng TMCP Đầu tư và Phát triển Việt Nam", shortName: "BIDV" },
  { bin: "970405", name: "Ngân hàng Nông nghiệp và Phát triển Nông thôn", shortName: "Agribank" },
  { bin: "970407", name: "Ngân hàng TMCP Kỹ thương Việt Nam", shortName: "Techcombank" },
  { bin: "970422", name: "Ngân hàng TMCP Quân đội", shortName: "MB Bank" },
  { bin: "970416", name: "Ngân hàng TMCP Á Châu", shortName: "ACB" },
  { bin: "970403", name: "Ngân hàng TMCP Sài Gòn Thương Tín", shortName: "Sacombank" },
  { bin: "970432", name: "Ngân hàng TMCP Việt Nam Thịnh Vượng", shortName: "VPBank" },
  { bin: "970423", name: "Ngân hàng TMCP Tiên Phong", shortName: "TPBank" },
  { bin: "970441", name: "Ngân hàng TMCP Quốc tế Việt Nam", shortName: "VIB" },
  { bin: "970443", name: "Ngân hàng TMCP Sài Gòn - Hà Nội", shortName: "SHB" },
  { bin: "970437", name: "Ngân hàng TMCP Phát triển TP.HCM", shortName: "HDBank" },
  { bin: "970440", name: "Ngân hàng TMCP Đông Nam Á", shortName: "SeABank" },
  { bin: "970426", name: "Ngân hàng TMCP Hàng Hải Việt Nam", shortName: "MSB" },
  { bin: "970448", name: "Ngân hàng TMCP Phương Đông", shortName: "OCB" },
  { bin: "970431", name: "Ngân hàng TMCP Xuất Nhập khẩu Việt Nam", shortName: "Eximbank" },
  { bin: "970449", name: "Ngân hàng TMCP Bưu điện Liên Việt", shortName: "LPBank" },
  { bin: "970409", name: "Ngân hàng TMCP Bắc Á", shortName: "Bac A Bank" },
  { bin: "970428", name: "Ngân hàng TMCP Nam Á", shortName: "Nam A Bank" },
  { bin: "970412", name: "Ngân hàng TMCP Đại Chúng Việt Nam", shortName: "PVcomBank" },
  { bin: "970400", name: "Ngân hàng TMCP Sài Gòn Công Thương", shortName: "Saigonbank" },
  { bin: "970429", name: "Ngân hàng TMCP Sài Gòn", shortName: "SCB" },
  { bin: "970452", name: "Ngân hàng TMCP Kiên Long", shortName: "Kienlongbank" },
  { bin: "970444", name: "Ngân hàng TMCP Xây dựng Việt Nam", shortName: "CBBank" },
];

export const findBankByBin = (bin: string | null): BankOption | undefined =>
  bin === null ? undefined : VN_BANKS.find((bank) => bank.bin === bin);
