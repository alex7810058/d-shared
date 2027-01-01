using System;
using System.Windows.Forms;

namespace DSP.Calculation
{
  /// <summary> Окно создания/редактирования сборки </summary>
  public partial class DspCreateDlg : Form
  {
    #region Fields
    private int _imageIndex;      // индекс иконки
    #endregion

    #region Constructors
    public DspCreateDlg(string dspName, int imageIndex)
    {
      InitializeComponent();
      DspName = dspName;
      ImageIndex = _imageIndex = imageIndex;
    }
    #endregion

    #region Properties
    /// <summary> Имя сборки, отображаемое в текстовом поле </summary>
    public string DspName { get; private set; }

    /// <summary> Индекс иконки для сборки </summary>
    public int ImageIndex { get; private set; }
    #endregion

    #region Methods
    /// <summary> Заполнение списка иконок и выбранной иконки </summary>
    private void FillImageControls()
    {
      for (var idx = 0; idx < IconHelper.ImageCount; idx++)
      {
        imgIcons.Images.Add(IconHelper.GetImageAt(idx));
        lvImages.Items.Add(new ListViewItem(string.Empty, idx));
      }
      pbImage.Image = IconHelper.GetImageAt(_imageIndex);
    }
    #endregion

    #region Event Handlers
    /// <summary> Загрузка диалогового окна </summary>
    private void DspCreateDlg_Load(object sender, EventArgs e)
    {
      tbDspName.Text = DspName;
      FillImageControls();
    }

    /// <summary> Выбор иконки </summary>
    private void lvImages_SelectedIndexChanged(object sender, EventArgs e)
    {
      if (lvImages.SelectedIndices.Count == 0) return;
      _imageIndex = lvImages.SelectedIndices[0];
      pbImage.Image = IconHelper.GetImageAt(_imageIndex);
    }

    /// <summary> Закрытие окна с сохранением </summary>
    private void btOK_Click(object sender, EventArgs e)
    {
      DspName = tbDspName.Text;
      ImageIndex = _imageIndex;
      Close();
    }

    /// <summary> Закрытие окна с отменой </summary>
    private void btCancel_Click(object sender, EventArgs e)
    {
      DspName = string.Empty;
      Close();
    }
    #endregion
  }
}
