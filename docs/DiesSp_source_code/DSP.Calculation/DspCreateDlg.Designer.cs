namespace DSP.Calculation
{
  partial class DspCreateDlg
  {
    /// <summary>
    /// Required designer variable.
    /// </summary>
    private System.ComponentModel.IContainer components = null;

    /// <summary>
    /// Clean up any resources being used.
    /// </summary>
    /// <param name="disposing">true if managed resources should be disposed; otherwise, false.</param>
    protected override void Dispose(bool disposing)
    {
      if (disposing && (components != null))
      {
        components.Dispose();
      }
      base.Dispose(disposing);
    }

    #region Windows Form Designer generated code

    /// <summary>
    /// Required method for Designer support - do not modify
    /// the contents of this method with the code editor.
    /// </summary>
    private void InitializeComponent()
    {
      this.components = new System.ComponentModel.Container();
      this.label1 = new System.Windows.Forms.Label();
      this.tbDspName = new System.Windows.Forms.TextBox();
      this.btCancel = new System.Windows.Forms.Button();
      this.btOK = new System.Windows.Forms.Button();
      this.lvImages = new System.Windows.Forms.ListView();
      this.imgIcons = new System.Windows.Forms.ImageList(this.components);
      this.pbImage = new System.Windows.Forms.PictureBox();
      this.label2 = new System.Windows.Forms.Label();
      ((System.ComponentModel.ISupportInitialize)(this.pbImage)).BeginInit();
      this.SuspendLayout();
      // 
      // label1
      // 
      this.label1.AutoSize = true;
      this.label1.Location = new System.Drawing.Point(12, 9);
      this.label1.Name = "label1";
      this.label1.Size = new System.Drawing.Size(71, 13);
      this.label1.TabIndex = 0;
      this.label1.Text = "Имя сборки:";
      // 
      // tbDspName
      // 
      this.tbDspName.Location = new System.Drawing.Point(33, 29);
      this.tbDspName.Name = "tbDspName";
      this.tbDspName.Size = new System.Drawing.Size(239, 20);
      this.tbDspName.TabIndex = 1;
      // 
      // btCancel
      // 
      this.btCancel.DialogResult = System.Windows.Forms.DialogResult.Cancel;
      this.btCancel.Location = new System.Drawing.Point(116, 150);
      this.btCancel.Name = "btCancel";
      this.btCancel.Size = new System.Drawing.Size(75, 23);
      this.btCancel.TabIndex = 5;
      this.btCancel.Text = "Отмена";
      this.btCancel.UseVisualStyleBackColor = true;
      this.btCancel.Click += new System.EventHandler(this.btCancel_Click);
      // 
      // btOK
      // 
      this.btOK.DialogResult = System.Windows.Forms.DialogResult.OK;
      this.btOK.Location = new System.Drawing.Point(197, 150);
      this.btOK.Name = "btOK";
      this.btOK.Size = new System.Drawing.Size(75, 23);
      this.btOK.TabIndex = 4;
      this.btOK.Text = "OK";
      this.btOK.UseVisualStyleBackColor = true;
      this.btOK.Click += new System.EventHandler(this.btOK_Click);
      // 
      // lvImages
      // 
      this.lvImages.LargeImageList = this.imgIcons;
      this.lvImages.Location = new System.Drawing.Point(12, 83);
      this.lvImages.Name = "lvImages";
      this.lvImages.Size = new System.Drawing.Size(260, 60);
      this.lvImages.SmallImageList = this.imgIcons;
      this.lvImages.TabIndex = 3;
      this.lvImages.TileSize = new System.Drawing.Size(24, 24);
      this.lvImages.UseCompatibleStateImageBehavior = false;
      this.lvImages.View = System.Windows.Forms.View.Tile;
      this.lvImages.SelectedIndexChanged += new System.EventHandler(this.lvImages_SelectedIndexChanged);
      // 
      // imgIcons
      // 
      this.imgIcons.ColorDepth = System.Windows.Forms.ColorDepth.Depth8Bit;
      this.imgIcons.ImageSize = new System.Drawing.Size(16, 16);
      this.imgIcons.TransparentColor = System.Drawing.Color.Transparent;
      // 
      // pbImage
      // 
      this.pbImage.Location = new System.Drawing.Point(12, 29);
      this.pbImage.Name = "pbImage";
      this.pbImage.Size = new System.Drawing.Size(20, 20);
      this.pbImage.TabIndex = 4;
      this.pbImage.TabStop = false;
      // 
      // label2
      // 
      this.label2.AutoSize = true;
      this.label2.Location = new System.Drawing.Point(12, 62);
      this.label2.Name = "label2";
      this.label2.Size = new System.Drawing.Size(82, 13);
      this.label2.TabIndex = 2;
      this.label2.Text = "Выбор иконки:";
      // 
      // DspCreateDlg
      // 
      this.AcceptButton = this.btOK;
      this.AutoScaleDimensions = new System.Drawing.SizeF(6F, 13F);
      this.AutoScaleMode = System.Windows.Forms.AutoScaleMode.Font;
      this.BackColor = System.Drawing.SystemColors.Info;
      this.CancelButton = this.btCancel;
      this.ClientSize = new System.Drawing.Size(284, 182);
      this.Controls.Add(this.label2);
      this.Controls.Add(this.lvImages);
      this.Controls.Add(this.pbImage);
      this.Controls.Add(this.btOK);
      this.Controls.Add(this.btCancel);
      this.Controls.Add(this.tbDspName);
      this.Controls.Add(this.label1);
      this.FormBorderStyle = System.Windows.Forms.FormBorderStyle.FixedDialog;
      this.MaximizeBox = false;
      this.MinimizeBox = false;
      this.Name = "DspCreateDlg";
      this.StartPosition = System.Windows.Forms.FormStartPosition.CenterParent;
      this.Text = "Создание сборки";
      this.Load += new System.EventHandler(this.DspCreateDlg_Load);
      ((System.ComponentModel.ISupportInitialize)(this.pbImage)).EndInit();
      this.ResumeLayout(false);
      this.PerformLayout();

    }

    #endregion

    private System.Windows.Forms.Label label1;
    private System.Windows.Forms.TextBox tbDspName;
    private System.Windows.Forms.Button btCancel;
    private System.Windows.Forms.Button btOK;
    private System.Windows.Forms.PictureBox pbImage;
    private System.Windows.Forms.ListView lvImages;
    private System.Windows.Forms.ImageList imgIcons;
    private System.Windows.Forms.Label label2;
  }
}