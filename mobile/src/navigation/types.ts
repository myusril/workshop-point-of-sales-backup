export type MainTab = "beranda" | "pelanggan" | "riwayat" | "akun";

export type RootStackParamList = {
  Login: undefined;
  Main: { tab?: MainTab } | undefined;
  Kasir: { vehicleId?: string; customerId?: string } | undefined;
  Receipt: { transactionId: string; autoPrint?: boolean };
  VehicleDetail: { vehicleId: string };
  CustomerForm: { customerId?: string; presetPlate?: string } | undefined;
  VehicleForm: { customerId?: string; vehicleId?: string; presetPlate?: string } | undefined;
  TransactionDetail: { transactionId: string };
  Printer: undefined;
  ChangePassword: undefined;
};
