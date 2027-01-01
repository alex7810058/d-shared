using System;
using System.Windows.Forms;
using Guardant;

namespace DSP.SupportServices
{
  public class GrdData : IDisposable
  {
    private const uint KeyCrypt = 0xA875401; //произвольное число для повышения стойкости защиты
    private const byte KeyCryptMask = 0xAA; //произвольное число для повышения стойкости защиты
    private const uint DevMask = 0x8000 + KeyCryptMask;
    private const int  MaxKey	= 32;
    private static readonly int[] VerCode = { 0x00+1, 0x5D+2, 0xFA+3, 0xD3+4, 0x24+5,
      0x5F+6, 0xBD+7, 0xA2+8, 0xC4+9, 0x5B+10, 0xBF+11, 0xD4+12, 0x58+13, 0xAD+14,
      0x66+15, 0x01+16, 0x0F+17, 0x93+18, 0xE6+19, 0x72+20, 0x01+21, 0x3B+22, 0xCB+23,
      0xDF+24, 0x23+25, 0x7E+26, 0xBD+27, 0xDF+28, 0xAD+29, 0xCC+30, 0x34+31, 0x00+32 };

    private static uint _public; //публичный код
    private static uint _privRd; //личный код чтения
    private static uint _public2; //публичный код 2
    private static uint _privRd2; //личный код чтения 2
    private static uint _publicOld; //публичный код 2
    private static uint _privRdOld; //личный код чтения 2

    private Handle _handle;
    private bool _isSign;

    public GrdData()
    {
      _public = 0x70aea45b - KeyCrypt;
      _privRd = 0x989534f2 - KeyCrypt;
      _public2 = 0x9ccb5d4b - KeyCrypt;
      _privRd2 = 0x83753e75 - KeyCrypt;
      _publicOld = 0x9ccd2dee - KeyCrypt;
      _privRdOld = 0x94f2eedd - KeyCrypt;
    }

    private void FindDongle(uint publicCode, uint readCode)
    {
      GrdExceptionApi.GrdSetAccessCodes(_handle, publicCode, readCode);
      GrdExceptionApi.GrdSetWorkMode(_handle, GrdWM.UAM);
      GrdExceptionApi.GrdSetFindMode(_handle, GrdFMR.Local, GrdFM.NProg | GrdFM.Type | GrdFM.Ver,
        1, 0, 0, 3, 0, GrdDT.ALL, GrdFMM.ALL, GrdFMI.ALL);      
    }

    public GrdE Init()
    {
      try
      {
        GrdExceptionApi.GrdStartup(GrdFMR.Local);
        _handle = GrdApi.GrdCreateHandle(GrdCHM.SingleThread);
        FindInfo fInfo;
        uint id;
        _isSign = true;
        FindDongle(_public + KeyCrypt, _privRd + KeyCrypt);
        if (GrdApi.GrdFind(_handle, GrdF.First, out id, out fInfo) == GrdE.OK)
          return GrdApi.GrdLogin(_handle, GrdLM.PerStation);

        FindDongle(_public2 + KeyCrypt, _privRd2 + KeyCrypt);
        if (GrdApi.GrdFind(_handle, GrdF.First, out id, out fInfo) == GrdE.OK)
          return GrdApi.GrdLogin(_handle, GrdLM.PerStation);

        _isSign = false;
        GrdExceptionApi.GrdSetAccessCodes(_handle, _publicOld + KeyCrypt, _privRdOld + KeyCrypt);
        GrdExceptionApi.GrdSetFindMode(_handle, GrdFMR.Local, GrdFM.Type, 1, 0, 0, 3, 0, GrdDT.ALL, GrdFMM.ALL, GrdFMI.ALL);
        return GrdApi.GrdLogin(_handle, GrdLM.PerStation);
      }
      catch (GrdException ex)
      {
        MessageBox.Show(ex.GrdError.GetErrorText());
        return ex.GrdError;
      }
      catch (Exception)
      {
        MessageBox.Show("Ошибка подключения ключа");
        return GrdE.Internal;
      }
    }

    private bool CheckPresence()
    {
      var err = GrdApi.GrdCheck(_handle);
      if (err == GrdE.InvalidHandle && Init() == GrdE.OK) err = GrdApi.GrdCheck(_handle);
      return err == GrdE.NeedLogin ? Init() == GrdE.OK : err == GrdE.OK;
    }

    private bool CheckDeviceMask(uint device)
    {
      if (!CheckPresence()) return false;
      uint data;
      var err = GrdApi.GrdRead(_handle, GrdUAM.Mask, out data);
      if (err != GrdE.OK) return false;
      return (data & (device - KeyCryptMask)) != 0u;
    }

    private bool CheckCode()
    {
      if (_isSign) return true;
      byte[] data;
      var err = GrdApi.GrdRead(_handle, 102, MaxKey, out data);
      if (err != GrdE.OK) return true;
      for (var i = 0; i < MaxKey; i++)
      {
        if (i > 0)
          data[i - 1] = 0;
        if (data[i] == VerCode[i] - (i + 1)) continue;
        return false;
      }
      return true;
    }

    public bool CheckKey()
    {
      return (CheckDeviceMask(DevMask) && CheckCode());
    }

    public void Dispose()
    {
      GrdApi.GrdLogout(_handle);
      GrdApi.GrdCloseHandle(_handle);
      GrdApi.GrdCleanup();
    }
  }
}
